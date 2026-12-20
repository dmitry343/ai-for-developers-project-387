// Trusted part of .github/workflows/opencode-audit.yml: checks the Lighthouse report, prepares its digest for the agent,
// adds the training finding and turns the answer of the agent into a plan of issues with protection from duplicates.
// The agent only proposes findings: every one is checked here against the report and the existing issues.
// No network: the workflow reads and writes GitHub with `gh`. Run `node scripts/opencode/audit.mjs` for the commands.
import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

/** Audit ID of the training finding: it never comes from Lighthouse. */
export const DEMO_AUDIT = 'opencode-audit-training'
/** Lighthouse marks an audit as passed from this score on. */
export const PASS_SCORE = 0.9
/** New issues per run at most: the rest wait for the next run. */
export const ISSUE_LIMIT = 5
export const LABEL = 'audit:lighthouse'
export const DEMO_LABEL = 'audit:demo'
export const REPORT_LABEL = 'audit:report'
/** Marker of the one issue that holds the output of the last audit. */
export const REPORT_MARKER = '<!-- opencode-audit:report -->'
/** The output of the agent in the report issue: the body of an issue holds 65 536 characters at most. */
const ANSWER_SIZE = 40000

const SCORED = new Set(['binary', 'numeric', 'metricSavings'])
const SEVERITIES = new Set(['high', 'medium', 'low'])

/** Hidden marker of the issue of one finding. One audit — one fingerprint, also for the training finding. */
export const fingerprint = (audit) => `lighthouse/${audit}`
export const marker = (audit) => `<!-- opencode-audit:${fingerprint(audit)} -->`
const MARKER = /<!-- opencode-audit:(lighthouse\/[a-z0-9-]+) -->/g

/** Why the report does not prove anything about the application; null for a usable report. */
export function reportError(report) {
  if (!report || typeof report !== 'object') return 'отчёт Lighthouse не создан или не читается'
  if (report.runtimeError) return `Lighthouse не загрузил страницу: ${report.runtimeError.code} — ${report.runtimeError.message}`
  const categories = Object.entries(report.categories ?? {})
  if (categories.length === 0) return 'в отчёте нет категорий'
  const missing = categories.filter(([, category]) => typeof category.score !== 'number').map(([id]) => id)
  if (missing.length > 0) return `нет оценки категорий: ${missing.join(', ')}`
  return null
}

/** Audits below the pass score that count towards a category score. */
export function failingAudits(report) {
  return Object.values(report.audits ?? {})
    .filter((audit) => SCORED.has(audit.scoreDisplayMode) && typeof audit.score === 'number' && audit.score < PASS_SCORE)
    .map((audit) => ({ id: audit.id, title: audit.title, score: audit.score, displayValue: audit.displayValue ?? null }))
    .sort((a, b) => a.score - b.score || a.id.localeCompare(b.id))
}

/** A copy of the report with one explicitly marked training finding; the original report stays as it is. */
export function withDemoFinding(report) {
  const copy = structuredClone(report)
  copy.audits[DEMO_AUDIT] = {
    id: DEMO_AUDIT,
    title: 'УЧЕБНАЯ НАХОДКА: демонстрация создания issue и дедупликации',
    description:
      'Добавлена workflow opencode-audit.yml по запросу учебного запуска (demo). Lighthouse её не находил, ' +
      'приложение исправлять не нужно. Повторный учебный запуск должен найти созданный issue и не создать второй.',
    score: 0,
    scoreDisplayMode: 'binary',
    displayValue: 'учебные данные',
    demo: true,
  }
  copy.opencodeAuditDemo = true
  return copy
}

const cut = (text, size) => (typeof text === 'string' && text.length > size ? `${text.slice(0, size)}…` : text)

/** Short data about the failing audits for the prompt; the whole report stays available to the agent as a file. */
export function digest(report) {
  const audits = report.audits ?? {}
  const categories = Object.fromEntries(
    Object.entries(report.categories ?? {}).map(([id, category]) => [id, { title: category.title, score: category.score }]),
  )
  return {
    url: report.finalDisplayedUrl ?? report.requestedUrl,
    fetchTime: report.fetchTime,
    lighthouseVersion: report.lighthouseVersion,
    formFactor: report.configSettings?.formFactor,
    demo: report.opencodeAuditDemo === true,
    categories,
    failingAudits: failingAudits(report).map(({ id }) => {
      const audit = audits[id]
      const items = Array.isArray(audit.details?.items) ? audit.details.items.slice(0, 5) : []
      return {
        id,
        title: audit.title,
        description: cut(audit.description, 600),
        score: audit.score,
        displayValue: audit.displayValue ?? null,
        demo: audit.demo === true,
        // Long items (snippets, stacks) are cut to a string excerpt: the agent reads the whole report when it needs it.
        items: items.map((item) => {
          const raw = JSON.stringify(item)
          return raw.length <= 800 ? item : { excerpt: cut(raw, 800) }
        }),
      }
    }),
  }
}

/** The findings from the last fenced `json` block of the answer; throws when there is none or it is malformed. */
export function extractFindings(answer) {
  const blocks = [...String(answer ?? '').matchAll(/```json[ \t]*\r?\n([\s\S]*?)\r?\n```/g)]
  if (blocks.length === 0) throw new Error('в ответе агента нет блока ```json с находками')
  let data
  try {
    data = JSON.parse(blocks.at(-1)[1])
  } catch (error) {
    throw new Error(`блок с находками не разбирается как JSON: ${error.message}`)
  }
  if (!data || !Array.isArray(data.findings)) throw new Error('в блоке с находками нет массива findings')
  return data.findings
}

/**
 * Text of the model must not notify anyone, look like a command or hide an HTML comment: a forged marker in the body
 * would give the issue the fingerprint of another audit.
 */
export const neutralize = (text) =>
  String(text ?? '')
    .replace(/@(?=[A-Za-z0-9-])/g, '@\u200b')
    .replace(/^\/(o)/gim, '\u200b/$1')
    .replace(/<!--/g, '&lt;!--')
    .replace(/-->/g, '--&gt;')

const text = (value, size) => (typeof value === 'string' ? neutralize(value.trim()).slice(0, size) : '')

/**
 * Decides which findings become new issues.
 * `issues`: every issue of the repository with `number`, `state` (OPEN/CLOSED), `stateReason`, `title` and `body`.
 * Returns `create` (new issues in order) and `skipped` (with the reason and the existing issue).
 */
export function planIssues({ findings, report, issues, demo = false, limit = ISSUE_LIMIT }) {
  const failing = new Map(failingAudits(report).map((audit) => [audit.id, audit]))
  // The report issue quotes the agent and is no finding: it neither owns a fingerprint nor is a duplicate of one.
  issues = issues.filter((issue) => !String(issue.body ?? '').startsWith(REPORT_MARKER))
  const byNumber = new Map(issues.map((issue) => [issue.number, issue]))
  const byFingerprint = new Map()
  for (const issue of [...issues].sort((a, b) => b.number - a.number)) {
    // The real marker closes the body: the last one wins over anything quoted above it.
    const found = [...String(issue.body ?? '').matchAll(MARKER)].at(-1)?.[1]
    if (found && !byFingerprint.has(found)) byFingerprint.set(found, issue)
  }

  const list = Array.isArray(findings) ? [...findings] : []
  // The training run always demonstrates the whole path, even when the agent forgot the training finding.
  if (demo && !list.some((finding) => finding?.audit === DEMO_AUDIT)) {
    list.push({
      audit: DEMO_AUDIT,
      title: 'Учебная находка аудита',
      severity: 'low',
      summary: 'Агент не описал учебную находку, поэтому workflow добавил её текст сам.',
      recommendation: 'Ничего исправлять не нужно: закройте issue после проверки.',
    })
  }

  const create = []
  const skipped = []
  const seen = new Set()
  for (const finding of list) {
    const audit = typeof finding?.audit === 'string' ? finding.audit : ''
    // The ID comes from the model: anything but a plain ID is not shown in the report issue and the summary.
    const shown = /^[a-z0-9-]{1,80}$/.test(audit) ? audit : '(неверный ID)'
    const skip = (reason, issue = null) => skipped.push({ audit: shown, reason, issue: issue && issue.number })
    if (!failing.has(audit)) {
      skip(audit === DEMO_AUDIT ? 'учебная находка в обычном запуске' : 'такой непройденной проверки нет в отчёте')
      continue
    }
    if (seen.has(audit)) {
      skip('повтор в ответе агента')
      continue
    }
    seen.add(audit)
    const existing = byFingerprint.get(fingerprint(audit))
    if (existing?.state === 'OPEN') {
      skip('уже есть открытый issue', existing)
      continue
    }
    if (existing && existing.stateReason !== 'COMPLETED') {
      skip('issue закрыт без исправления, владелец уже решил', existing)
      continue
    }
    const duplicate = byNumber.get(Number(finding.duplicate_of))
    if (duplicate?.state === 'OPEN') {
      skip('агент нашёл открытую задачу о том же', duplicate)
      continue
    }
    if (create.length >= limit) {
      skip(`больше ${limit} новых issues за запуск, отложено до следующего`)
      continue
    }
    const title = text(finding.title, 100) || failing.get(audit).title
    create.push({
      audit,
      demo: audit === DEMO_AUDIT,
      title: audit === DEMO_AUDIT ? `[Учебный аудит] ${title}` : `Lighthouse: ${title}`,
      severity: SEVERITIES.has(finding.severity) ? finding.severity : 'medium',
      summary: text(finding.summary, 3000),
      evidence: text(finding.evidence, 3000),
      recommendation: text(finding.recommendation, 3000),
      files: (Array.isArray(finding.files) ? finding.files : [])
        .filter((file) => typeof file === 'string' && /^[\w./@[\]-]{1,200}$/.test(file))
        .slice(0, 10),
      regressionOf: existing ? existing.number : null,
      lighthouse: failing.get(audit),
    })
  }
  return { create, skipped }
}

/** Body of the issue of one planned finding. Facts about the audit come from the report, not from the agent. */
export function issueBody(item, { url, runUrl, artifact, fetchTime, lighthouseVersion }) {
  const { lighthouse } = item
  const lines = []
  if (item.demo) {
    lines.push(
      '> [!NOTE]',
      '> **Учебный отчёт.** Находку добавил workflow в учебном запуске, Lighthouse её не находил. Issue показывает,',
      '> как аудит создаёт задачи и защищает их от дублей. Исправлять приложение не нужно, закройте issue после проверки.',
      '',
    )
  }
  lines.push(
    '> Создано еженедельным аудитом `opencode-audit.yml`: отчёт Lighthouse разобрал агент OpenCode. Это предварительная',
    '> находка: проверьте её перед работой.',
    '',
    '## Находка',
    '',
    item.summary || lighthouse.title,
    '',
    '## Данные Lighthouse',
    '',
    `- Проверка: \`${item.audit}\` — ${lighthouse.title}`,
    `- Оценка: ${lighthouse.score}${lighthouse.displayValue ? ` (${neutralize(lighthouse.displayValue)})` : ''}`,
    `- Важность по оценке агента: ${item.severity}`,
    `- Адрес: ${url}`,
    `- Отчёт: Lighthouse ${lighthouseVersion}, ${fetchTime}, артефакт \`${artifact}\` [запуска](${runUrl})`,
  )
  if (item.regressionOf) lines.push(`- Повтор после исправления в #${item.regressionOf}`)
  if (item.evidence) lines.push('', '## Подробности', '', item.evidence)
  if (item.recommendation) lines.push('', '## Что сделать', '', item.recommendation)
  if (item.files.length > 0) lines.push('', '## Где смотреть в коде', '', ...item.files.map((file) => `- \`${file}\``))
  lines.push('', marker(item.audit), '')
  return lines.join('\n')
}

/**
 * Body of the report issue: the result of the last run, replaced on every run instead of a new comment.
 * `status`: `ok` (the audit and the publication are complete), `audit_failed` (no usable report or answer) or
 * `publish_failed` (the answer was not parsed or an issue was not created).
 */
export function reportBody(input) {
  const { status, reason, url, runUrl, runDate, artifact, demo, digest: data, answer, created = [], plan } = input
  const lines = [
    REPORT_MARKER,
    '> Этот issue ведёт workflow `opencode-audit.yml`: после каждого запуска его текст заменяется отчётом последнего',
    '> запуска, новых комментариев нет. Находки — отдельными issues с меткой `audit:lighthouse`. Прежние отчёты —',
    '> в [истории запусков](../actions/workflows/opencode-audit.yml) и их артефактах.',
    '',
    `## Последний запуск: ${runDate} · [лог](${runUrl})`,
    '',
  ]
  if (status === 'audit_failed') {
    lines.push(
      '**Итог: ❌ аудит не выполнен.** Это не значит, что проблем нет: отчёт не собран или не разобран, issues не создавались.',
      '',
      `- Причина: ${neutralize(reason) || 'аудит прерван (тайм-аут задания или сбой раннера), подробности в логе'}`,
      `- Адрес: ${url || 'не задан'}`,
    )
    return `${lines.join('\n')}\n`
  }
  const count = created.length
  const verdict =
    status === 'publish_failed'
      ? `**Итог: ⚠️ публикация не завершена.** ${neutralize(reason) || 'Подробности в логе.'} Это не значит, что проблем нет.`
      : count > 0
        ? `**Итог: создано новых issues — ${count}.**`
        : '**Итог: ✅ новых находок нет.** Отчёт полный, агент разобрал его, issues не создавались.'
  lines.push(verdict, '', `- Адрес: ${url}`)
  if (data) lines.push(`- Lighthouse ${data.lighthouseVersion}, ${data.fetchTime}, артефакт \`${artifact}\``)
  if (demo) lines.push('- **Учебный запуск:** в отчёт добавлена явно помеченная учебная находка `' + DEMO_AUDIT + '`.')
  if (data) {
    lines.push('', '### Оценки', '')
    for (const category of Object.values(data.categories)) lines.push(`- ${category.title}: ${Math.round(category.score * 100)}`)
    const failing = data.failingAudits.map((audit) => `\`${audit.id}\``).join(', ')
    lines.push('', `Непройденные проверки: ${failing || 'нет'}.`)
  }
  if (count > 0) lines.push('', '### Новые issues', '', ...created.map((item) => `- #${item.number} — \`${item.audit}\``))
  if (plan?.skipped?.length > 0) {
    lines.push('', '### Пропущенные находки', '')
    for (const item of plan.skipped) lines.push(`- \`${item.audit}\`: ${item.reason}${item.issue ? ` (#${item.issue})` : ''}`)
  }
  const text = neutralize(answer).trim()
  lines.push('', '### Вывод агента', '', text ? cut(text, ANSWER_SIZE) : 'Агент не вернул текст ответа.')
  return `${lines.join('\n')}\n`
}

function main([command, ...args]) {
  const json = (file) => JSON.parse(readFileSync(file, 'utf8'))
  switch (command) {
    // check <report.json>: exits with 1 and the reason when the report proves nothing.
    case 'check': {
      let report = null
      try {
        report = json(args[0])
      } catch {}
      const error = reportError(report)
      if (error) {
        process.stdout.write(`${error}\n`)
        return 1
      }
      return 0
    }
    // demo <report.json> <out.json>
    case 'demo':
      writeFileSync(args[1], JSON.stringify(withDemoFinding(json(args[0]))))
      return 0
    // digest <report.json>
    case 'digest':
      process.stdout.write(`${JSON.stringify(digest(json(args[0])), null, 1)}\n`)
      return 0
    // plan <answer.md> <report.json> <issues.json> <demo> <out.json>
    case 'plan': {
      const [answer, report, issues, demo, out] = args
      const findings = extractFindings(readFileSync(answer, 'utf8'))
      const plan = planIssues({ findings, report: json(report), issues: json(issues), demo: demo === 'true' })
      writeFileSync(out, JSON.stringify(plan, null, 1))
      return 0
    }
    // body <plan.json> <index> <context.json>
    case 'body': {
      const plan = json(args[0])
      process.stdout.write(issueBody(plan.create[Number(args[1])], json(args[2])))
      return 0
    }
    // report <dir> with the environment of the step: see "Publish the report" in the workflow.
    case 'report': {
      const { env } = process
      const read = (name, parse = true) => {
        try {
          const content = readFileSync(`${args[0]}/${name}`, 'utf8')
          return parse ? JSON.parse(content) : content
        } catch {
          return undefined
        }
      }
      const created = (read('created.ndjson', false) ?? '').split('\n').filter(Boolean).map((line) => JSON.parse(line))
      // An answer without usable findings means no audit, not a failed publication: the plan writes why to plan.err.
      const unparsed = (read('plan.err', false) ?? '').trim()
      process.stdout.write(
        reportBody({
          status: unparsed ? 'audit_failed' : env.STATUS,
          // plan.err exists after every plan, empty when it succeeded.
          reason: unparsed ? `ответ агента не разобран: ${unparsed}` : (env.REASON ?? '').trim(),
          url: env.APP_URL,
          runUrl: env.RUN_URL,
          runDate: env.RUN_DATE,
          artifact: env.ARTIFACT_REPORT,
          demo: env.DEMO === 'true',
          digest: read('digest.json'),
          answer: read('answer.md', false),
          created,
          plan: read('plan.json'),
        }),
      )
      return 0
    }
    default:
      process.stderr.write('usage: audit.mjs check|demo|digest|plan|body|report ...\n')
      return 2
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2))
  } catch (error) {
    process.stderr.write(`${error.message}\n`)
    process.exitCode = 1
  }
}
