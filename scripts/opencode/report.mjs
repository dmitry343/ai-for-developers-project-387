// Builds the comment of the job `report` in .github/workflows/opencode.yml: the answer of the agent and, when the run
// has stopped, the reason, the last commit and the status. Needs neither the model nor the runner of the agent.
// Reads the environment, prints Markdown.
import { pathToFileURL } from 'node:url'

const REASONS = {
  limit_exhausted: 'исчерпан бюджет запусков на этот PR, модель не вызывалась',
  timeout: 'превышен тайм-аут агента',
  infra: 'ошибка подготовки окружения, упавший шаг указан в логах',
  agent_failed: 'агент завершился с ошибкой',
}

/** Why the run has stopped; null when the agent has finished normally. */
export function stopReason({ result, exhausted, agentOutcome, agentReason }) {
  if (result === 'success') return null
  if (exhausted === 'true') return 'limit_exhausted'
  if (agentReason === 'timeout' || agentReason === 'agent_failed') return agentReason
  // The job has no time limit that fires before those of its steps: `cancelled` means a person or GitHub did it.
  if (result === 'cancelled' || agentOutcome === 'failure') return 'agent_failed'
  return 'infra'
}

export function buildReport(input) {
  const { result, answer, detail, used, limit, sha, runUrl } = input
  const reason = stopReason(input)
  const log = `[Лог запуска](${runUrl})`
  const attempts = used ? `Попытки на этот PR: ${used} из ${limit}` : ''
  if (!reason) {
    const text = answer || 'Агент завершил работу, но текст ответа передать не удалось.'
    return `${text}\n\n---\n${[log, attempts].filter(Boolean).join(' · ')}\n`
  }
  const explanation = detail || (result === 'cancelled' ? 'запуск отменён' : REASONS[reason])
  const summary = [
    '⚠️ **Запуск остановлен. Статус: нужен человек**',
    '',
    `- Причина: \`${reason}\` — ${explanation}`,
    `- Последний SHA: \`${sha || 'не удалось определить'}\``,
    `- Логи: ${log}`,
  ]
  if (attempts) summary.push(`- ${attempts}`)
  if (answer) summary.push('', '---', '', answer)
  return `${summary.join('\n')}\n`
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { env } = process
  process.stdout.write(
    buildReport({
      result: env.RESULT,
      exhausted: env.EXHAUSTED,
      agentOutcome: env.AGENT_OUTCOME,
      agentReason: env.AGENT_REASON,
      answer: env.ANSWER,
      detail: env.DETAIL,
      used: env.USED,
      limit: env.LIMIT,
      sha: env.SHA,
      runUrl: env.RUN_URL,
    }),
  )
}
