import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  DEMO_AUDIT,
  digest,
  extractFindings,
  failingAudits,
  issueBody,
  marker,
  planIssues,
  REPORT_MARKER,
  reportBody,
  reportError,
  withDemoFinding,
} from './audit.mjs'

const workflow = readFileSync(new URL('../../.github/workflows/opencode-audit.yml', import.meta.url), 'utf8')
const script = new URL('./audit.mjs', import.meta.url).pathname

/** A small Lighthouse report: two failing audits, one passed, one informative. */
function report() {
  return {
    lighthouseVersion: '13.9.1',
    requestedUrl: 'https://app.test/',
    finalDisplayedUrl: 'https://app.test/',
    fetchTime: '2026-12-21T06:20:00.000Z',
    configSettings: { formFactor: 'mobile' },
    runtimeError: null,
    categories: { performance: { title: 'Performance', score: 0.97 }, seo: { title: 'SEO', score: 0.91 } },
    audits: {
      'meta-description': { id: 'meta-description', title: 'No meta description', score: 0, scoreDisplayMode: 'binary' },
      'unused-javascript': {
        id: 'unused-javascript',
        title: 'Reduce unused JavaScript',
        score: 0.5,
        scoreDisplayMode: 'metricSavings',
        displayValue: 'Est savings of 40 KiB',
        details: { items: [{ url: 'https://app.test/_nuxt/a.js', wastedBytes: 40000 }, { snippet: 'x'.repeat(2000) }] },
      },
      'document-title': { id: 'document-title', title: 'Has a title', score: 1, scoreDisplayMode: 'binary' },
      diagnostics: { id: 'diagnostics', title: 'Diagnostics', score: null, scoreDisplayMode: 'informative' },
    },
  }
}

const finding = (audit, extra = {}) => ({ audit, title: `Проблема ${audit}`, severity: 'low', summary: 'Суть', ...extra })
const issue = (number, audit, state = 'OPEN', stateReason = '') => ({
  number,
  title: `Lighthouse: ${audit}`,
  state,
  stateReason,
  body: `текст\n\n${marker(audit)}\n`,
})

test('a report without a loaded page or without scores proves nothing', () => {
  assert.equal(reportError(report()), null)
  assert.match(reportError(null), /не создан/)
  const failed = { ...report(), runtimeError: { code: 'ERRORED_DOCUMENT_REQUEST', message: 'Status code: 503' } }
  assert.match(reportError(failed), /ERRORED_DOCUMENT_REQUEST.*503/)
  assert.match(reportError({ ...report(), categories: { seo: { score: null } } }), /нет оценки категорий: seo/)
  assert.match(reportError({ ...report(), categories: {} }), /нет категорий/)
})

test('failing audits are the scored ones below the pass score, worst first', () => {
  assert.deepEqual(
    failingAudits(report()).map((audit) => audit.id),
    ['meta-description', 'unused-javascript'],
  )
})

test('the training finding is marked and changes only a copy', () => {
  const original = report()
  const demo = withDemoFinding(original)
  assert.equal(original.audits[DEMO_AUDIT], undefined)
  assert.equal(demo.audits[DEMO_AUDIT].demo, true)
  assert.match(demo.audits[DEMO_AUDIT].title, /УЧЕБНАЯ/)
  const data = digest(demo)
  assert.equal(data.demo, true)
  assert.ok(data.failingAudits.some((audit) => audit.id === DEMO_AUDIT && audit.demo))
  assert.equal(digest(original).demo, false)
})

test('the digest cuts long details', () => {
  const [, unused] = digest(report()).failingAudits
  assert.deepEqual(unused.items[0], { url: 'https://app.test/_nuxt/a.js', wastedBytes: 40000 })
  assert.ok(unused.items[1].excerpt.length <= 801)
})

test('findings come from the last json block of the answer', () => {
  const answer = 'Обзор\n```json\n{"findings": [{"audit": "old"}]}\n```\nИтог\n```json\n{"findings": [{"audit": "meta-description"}]}\n```\n'
  assert.deepEqual(extractFindings(answer), [{ audit: 'meta-description' }])
  assert.deepEqual(extractFindings('Нечего исправлять\n```json\n{"findings": []}\n```'), [])
  assert.throws(() => extractFindings(''), /нет блока/)
  assert.throws(() => extractFindings('```json\n{oops}\n```'), /не разбирается/)
  assert.throws(() => extractFindings('```json\n{"items": []}\n```'), /нет массива findings/)
})

test('a new finding becomes an issue; facts it claims are checked against the report', () => {
  const plan = planIssues({
    findings: [
      finding('meta-description'),
      finding('document-title'),
      finding('made-up'),
      finding('meta-description'),
      finding(`x\` @someone ${'y'.repeat(100)}`),
    ],
    report: report(),
    issues: [],
  })
  assert.deepEqual(
    plan.create.map((item) => [item.audit, item.title]),
    [['meta-description', 'Lighthouse: Проблема meta-description']],
  )
  assert.deepEqual(
    plan.skipped.map((item) => [item.audit, item.reason]),
    [
      ['document-title', 'такой непройденной проверки нет в отчёте'],
      ['made-up', 'такой непройденной проверки нет в отчёте'],
      ['meta-description', 'повтор в ответе агента'],
      ['(неверный ID)', 'такой непройденной проверки нет в отчёте'],
    ],
  )
})

test('duplicates: open, rejected, fixed and mentioned issues', () => {
  const findings = [finding('meta-description'), finding('unused-javascript')]
  const open = planIssues({ findings, report: report(), issues: [issue(20, 'meta-description')] })
  assert.deepEqual(open.create.map((item) => item.audit), ['unused-javascript'])
  assert.deepEqual(open.skipped, [{ audit: 'meta-description', reason: 'уже есть открытый issue', issue: 20 }])

  const rejected = planIssues({ findings, report: report(), issues: [issue(21, 'unused-javascript', 'CLOSED', 'NOT_PLANNED')] })
  assert.deepEqual(rejected.skipped.map((item) => item.issue), [21])

  // Only the last marker of a body counts: an older body may quote another marker above the real one.
  const quoted = { ...issue(23, 'meta-description'), body: `${marker('unused-javascript')}\n${marker('meta-description')}` }
  const last = planIssues({ findings, report: report(), issues: [quoted] })
  assert.deepEqual(last.create.map((item) => item.audit), ['unused-javascript'])

  // The newest issue with the fingerprint decides: a fixed one that came back is a regression.
  const fixed = [issue(22, 'meta-description', 'CLOSED', 'COMPLETED'), issue(12, 'meta-description', 'CLOSED', 'NOT_PLANNED')]
  const regression = planIssues({ findings, report: report(), issues: fixed })
  assert.equal(regression.create[0].regressionOf, 22)

  const human = { number: 30, title: 'Нет описания страницы', state: 'OPEN', stateReason: '', body: 'от человека' }
  const mentioned = planIssues({
    findings: [finding('meta-description', { duplicate_of: 30 }), finding('unused-javascript', { duplicate_of: 999 })],
    report: report(),
    issues: [human],
  })
  assert.deepEqual(mentioned.skipped, [{ audit: 'meta-description', reason: 'агент нашёл открытую задачу о том же', issue: 30 }])
  assert.deepEqual(mentioned.create.map((item) => item.audit), ['unused-javascript'])
})

test('new issues per run are limited', () => {
  const plan = planIssues({ findings: [finding('meta-description'), finding('unused-javascript')], report: report(), issues: [], limit: 1 })
  assert.equal(plan.create.length, 1)
  assert.match(plan.skipped[0].reason, /отложено/)
})

test('the training finding: only in a training run, always there, deduplicated by its fingerprint', () => {
  const demo = withDemoFinding(report())
  assert.equal(planIssues({ findings: [finding(DEMO_AUDIT)], report: report(), issues: [] }).create.length, 0)

  const first = planIssues({ findings: [], report: demo, issues: [], demo: true })
  assert.deepEqual(first.create.map((item) => [item.audit, item.demo]), [[DEMO_AUDIT, true]])
  assert.match(first.create[0].title, /^\[Учебный аудит\]/)

  const again = planIssues({ findings: [finding(DEMO_AUDIT)], report: demo, issues: [issue(40, DEMO_AUDIT)], demo: true })
  assert.deepEqual(again, { create: [], skipped: [{ audit: DEMO_AUDIT, reason: 'уже есть открытый issue', issue: 40 }] })
})

test('the issue body takes facts from the report, carries the marker and neutralizes mentions', () => {
  const [item] = planIssues({
    findings: [
      finding('unused-javascript', {
        summary: 'Спросите @someone',
        recommendation: '/oc исправь',
        files: ['frontend/nuxt.config.ts', '../../etc/passwd; rm', 7],
        severity: 'urgent',
      }),
    ],
    report: report(),
    issues: [],
  }).create
  const body = issueBody(item, {
    url: 'https://app.test/',
    runUrl: 'https://github.test/run/1',
    artifact: 'lighthouse-report-1-1',
    fetchTime: '2026-12-21T06:20:00.000Z',
    lighthouseVersion: '13.9.1',
  })
  for (const part of ['`unused-javascript`', 'Est savings of 40 KiB', 'lighthouse-report-1-1', '`frontend/nuxt.config.ts`', 'medium']) {
    assert.ok(body.includes(part), part)
  }
  assert.ok(body.trimEnd().endsWith(marker('unused-javascript')))
  assert.doesNotMatch(body, /@someone/)
  assert.doesNotMatch(body, /^\/oc/m)
  assert.doesNotMatch(body, /passwd/)
  assert.doesNotMatch(body, /Учебный отчёт/)

  const [forged] = planIssues({
    findings: [finding('meta-description', { summary: `текст ${marker('unused-javascript')}`, evidence: '<!-- скрыто -->' })],
    report: report(),
    issues: [],
  }).create
  const forgedBody = issueBody(forged, {})
  assert.equal(forgedBody.match(/<!--/g).length, 1)
  assert.ok(forgedBody.trimEnd().endsWith(marker('meta-description')))

  const demo = planIssues({ findings: [], report: withDemoFinding(report()), issues: [], demo: true }).create[0]
  assert.match(issueBody(demo, {}), /\*\*Учебный отчёт\.\*\*/)
})

test('the command line: check fails on a broken report, plan fails on an answer without findings', () => {
  const temp = mkdtempSync(join(tmpdir(), 'opencode-audit-'))
  try {
    const file = (name, content) => (writeFileSync(join(temp, name), content), join(temp, name))
    const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' })
    assert.equal(run('check', file('ok.json', JSON.stringify(report()))).status, 0)
    const broken = run('check', file('broken.json', '{"runtimeError": {"code": "X", "message": "down"}}'))
    assert.equal(broken.status, 1)
    assert.match(broken.stdout, /X — down/)
    assert.equal(run('check', join(temp, 'missing.json')).status, 1)

    const issues = file('issues.json', '[]')
    const out = join(temp, 'plan.json')
    const silent = run('plan', file('a.md', 'Агент не ответил'), join(temp, 'ok.json'), issues, 'false', out)
    assert.equal(silent.status, 1)
    assert.match(silent.stderr, /нет блока/)
    const answer = file('b.md', '```json\n{"findings": [{"audit": "meta-description", "title": "Описание"}]}\n```')
    assert.equal(run('plan', answer, join(temp, 'ok.json'), issues, 'false', out).status, 0)
    assert.equal(JSON.parse(readFileSync(out, 'utf8')).create[0].audit, 'meta-description')

    // The report issue: an answer that the plan could not parse is a failed audit, not a failed publication.
    const dir = join(temp, 'audit')
    mkdirSync(dir)
    writeFileSync(join(dir, 'plan.err'), 'в ответе агента нет блока ```json с находками\n')
    const env = { PATH: process.env.PATH, STATUS: 'publish_failed', RUN_URL: 'https://github.test/run/1', RUN_DATE: 'сегодня' }
    const body = spawnSync(process.execPath, [script, 'report', dir], { env, encoding: 'utf8' }).stdout
    assert.match(body, /аудит не выполнен[\s\S]*Причина: ответ агента не разобран: в ответе агента нет блока/)
    writeFileSync(join(dir, 'plan.err'), '')
    const publish = spawnSync(process.execPath, [script, 'report', dir], { env: { ...env, REASON: 'сбой Issues' }, encoding: 'utf8' })
    assert.match(publish.stdout, /публикация не завершена\.\*\* сбой Issues/)
  } finally {
    rmSync(temp, { recursive: true })
  }
})

const run = { runUrl: 'https://github.test/run/1', runDate: '2026-12-21 06:30 UTC', artifact: 'lighthouse-report-1-1', url: 'https://app.test/' }

test('the report issue holds the output of a run without new findings', () => {
  const body = reportBody({
    ...run,
    status: 'ok',
    digest: digest(report()),
    answer: 'Всё в порядке, @someone\n<!-- opencode-audit:lighthouse/meta-description -->',
    plan: { create: [], skipped: [{ audit: 'meta-description', reason: 'уже есть открытый issue', issue: 20 }] },
  })
  assert.ok(body.startsWith(REPORT_MARKER))
  for (const part of ['новых находок нет', 'SEO: 91', '`meta-description`, `unused-javascript`', '(#20)', 'Всё в порядке', '(https://github.test/run/1)']) {
    assert.ok(body.includes(part), part)
  }
  // The quoted agent can neither notify anyone nor hand the report issue the fingerprint of a finding.
  assert.doesNotMatch(body, /@someone|<!-- opencode-audit:lighthouse/)
  assert.equal(planIssues({ findings: [finding('meta-description', { duplicate_of: 50 })], report: report(), issues: [
    { number: 50, title: 'отчёт', state: 'OPEN', stateReason: '', body: `${body}\n${marker('meta-description')}` },
  ] }).create.length, 1)
})

test('the report issue names new issues, failures and a cut answer', () => {
  const created = reportBody({ ...run, status: 'ok', digest: digest(report()), answer: 'а'.repeat(50000), created: [{ number: 31, audit: 'meta-description' }] })
  assert.match(created, /создано новых issues — 1[\s\S]*- #31 — `meta-description`/)
  assert.ok(created.length < 65536)

  const failed = reportBody({ ...run, status: 'audit_failed', reason: 'приложение недоступно' })
  assert.match(failed, /аудит не выполнен[\s\S]*не значит, что проблем нет[\s\S]*Причина: приложение недоступно/)
  assert.doesNotMatch(failed, /новых находок нет/)
  assert.match(reportBody({ ...run, status: 'audit_failed' }), /тайм-аут задания или сбой раннера/)

  const unparsed = reportBody({ ...run, status: 'publish_failed', reason: 'в ответе агента нет блока', digest: digest(report()), answer: '' })
  assert.match(unparsed, /публикация не завершена\.\*\* в ответе агента нет блока[\s\S]*не значит, что проблем нет/)
  assert.match(unparsed, /Агент не вернул текст ответа/)
})

/** `run` of a step of the workflow, without the indentation. */
function stepScript(name) {
  const [, block] = workflow.match(new RegExp(`- name: ${name}\\n[\\s\\S]*? {8}run: \\|\\n((?: {10}.*\\n|\\n)+)`))
  return block.replace(/^ {10}/gm, '')
}

test('an application that does not answer fails the audit and says that no report exists', () => {
  const temp = mkdtempSync(join(tmpdir(), 'opencode-audit-wait-'))
  try {
    mkdirSync(join(temp, 'bin'))
    writeFileSync(join(temp, 'bin/curl'), '#!/bin/sh\nprintf 503\n')
    writeFileSync(join(temp, 'bin/sleep'), '#!/bin/sh\nexit 0\n')
    chmodSync(join(temp, 'bin/curl'), 0o755)
    chmodSync(join(temp, 'bin/sleep'), 0o755)
    const summary = join(temp, 'summary.md')
    const code = stepScript('Wait for the application').replace('SECONDS + 360', 'SECONDS')
    const run = (url) =>
      spawnSync('bash', ['-eo', 'pipefail', '-c', code], {
        env: { PATH: `${join(temp, 'bin')}:${process.env.PATH}`, APP_URL: url, GITHUB_STEP_SUMMARY: summary, RUNNER_TEMP: temp },
        encoding: 'utf8',
      })
    const down = run('https://app.test/')
    assert.equal(down.status, 1)
    assert.match(down.stdout, /HTTP 503/)
    assert.match(readFileSync(summary, 'utf8'), /приложение недоступно[\s\S]*не значит, что проблем нет/)
    // The step has explained the failure itself: the general report stays silent.
    // The reason goes to the output of the job: `publish` writes it into the report issue.
    const output = join(temp, 'output')
    const report = (failed) => {
      writeFileSync(output, '')
      const step = spawnSync('bash', ['-eo', 'pipefail', '-c', stepScript('Report a failed audit')], {
        env: { PATH: process.env.PATH, GITHUB_STEP_SUMMARY: summary, GITHUB_OUTPUT: output, RUNNER_TEMP: temp, FAILED: failed },
        encoding: 'utf8',
      })
      return { status: step.status, reason: readFileSync(output, 'utf8').match(/^reason=(.*)$/m)?.[1] }
    }
    writeFileSync(summary, '')
    const explained = report('Lighthouse')
    assert.equal(explained.status, 0)
    assert.match(explained.reason, /^приложение недоступно: `https:\/\/app\.test\/` .*HTTP 503/)
    assert.equal(readFileSync(summary, 'utf8'), '')

    // A wrong APP_URL, a failed agent and the rest are reported by the general step.
    rmSync(join(temp, 'explained'))
    assert.equal(run('').status, 1)
    assert.equal(readFileSync(summary, 'utf8'), '')
    assert.deepEqual(report('агент OpenCode'), { status: 0, reason: 'сбой на шаге: агент OpenCode' })
    assert.match(readFileSync(summary, 'utf8'), /Аудит не выполнен[\s\S]*агент OpenCode[\s\S]*не значит, что проблем нет/)

    writeFileSync(join(temp, 'bin/curl'), '#!/bin/sh\nprintf 200\n')
    assert.equal(run('https://app.test/').status, 0)
  } finally {
    rmSync(temp, { recursive: true })
  }
})

test('the workflow keeps its rights and limits', () => {
  const code = workflow.replace(/^ *#.*\n/gm, '')
  assert.match(code, /\non:\n {2}schedule:\n {4}- cron: '\d+ \d+ \* \* \d'\n {2}workflow_dispatch:/)
  assert.match(code, /\npermissions: \{\}\n/)
  assert.match(code, /\nconcurrency:\n {2}group: opencode-audit\n {2}cancel-in-progress: false\n/)
  assert.doesNotMatch(workflow, /AGENT_GITHUB_TOKEN/)
  assert.doesNotMatch(code, /contents: write|pull-requests: write/)

  const [, audit] = code.match(/\n {2}audit:\n([\s\S]*?)\n {2}publish:\n/)
  const [, publish] = code.match(/\n {2}publish:\n([\s\S]*)$/)
  assert.match(audit, /timeout-minutes: \d+/)
  assert.match(publish, /timeout-minutes: \d+/)
  assert.match(audit, /permissions:\n {6}contents: read\n {6}issues: read\n/)
  assert.match(publish, /permissions:\n {6}contents: read\n {6}issues: write\n/)
  assert.doesNotMatch(publish, /OPENCODE_API_KEY/)
  // The report issue is written also after a failed audit, by replacing its body: never a new comment.
  assert.match(publish, /^ {4}needs: audit\n {4}if: \$\{\{ !cancelled\(\) \}\}\n/)
  assert.match(publish, /- name: Publish the report issue\n {8}if: \$\{\{ !cancelled\(\) \}\}/)
  assert.match(publish, /gh issue edit "\$number" --body-file/)
  assert.doesNotMatch(code, /gh (issue|pr) comment/)
  // The failure of the publication is reported last and only after a complete audit.
  assert.match(publish, /- name: Report a failed publication\n {8}if: \$\{\{ failure\(\) && env\.AUDIT_OK == 'true' \}\}\n[\s\S]*$/)
  assert.ok(publish.indexOf('Report a failed publication') > publish.indexOf('Publish the report issue'))
  // "Re-run failed jobs" repeats `publish` in a new attempt: the names of the artifacts come from the audit attempt.
  assert.doesNotMatch(publish, /run_attempt/)
  assert.match(publish, /ARTIFACT_AUDIT: \$\{\{ needs\.audit\.outputs\.audit-artifact \}\}/)
  // Only contexts that GitHub surely allows in the outputs of a job, and the same names as the steps use.
  const outputs = audit.match(/\n {4}outputs:\n((?: {6}.*\n)+)/)[1]
  assert.doesNotMatch(outputs, /\$\{\{ env\./)
  for (const [output, name] of [['report-artifact', 'ARTIFACT_REPORT'], ['audit-artifact', 'ARTIFACT_AUDIT']]) {
    const value = outputs.match(new RegExp(`${output}: (.*)\\n`))[1]
    assert.equal(audit.match(new RegExp(`\\n {6}${name}: (.*)\\n`))[1], value, name)
  }
  assert.match(code, /vars\.APP_URL/)

  // The agent gets the model key and nothing else; its tools only read.
  const [, agent] = code.match(/- name: Run OpenCode\n([\s\S]*?)\n {6}- name:/)
  assert.doesNotMatch(agent, /GH_TOKEN|GITHUB_TOKEN|github\.token/)
  assert.match(agent, /opencode\/deepseek-v4\.1-flash/)
  const permissions = JSON.parse(agent.match(/OPENCODE_CONFIG_CONTENT: >-\n([\s\S]*?\]\})/)[1])
  assert.deepEqual(permissions.permissions[0], { action: '*', resource: '*', effect: 'deny' })
  assert.deepEqual(
    permissions.permissions.filter((rule) => rule.effect === 'allow').map((rule) => rule.action),
    ['read', 'glob', 'grep'],
  )
  // The same version of OpenCode as the other workflows.
  const version = (file) => readFileSync(new URL(`../../.github/workflows/${file}`, import.meta.url), 'utf8').match(/@opencode\/cli@([\d.]+)/)[1]
  assert.equal(version('opencode-audit.yml'), version('opencode-review.yml'))
})
