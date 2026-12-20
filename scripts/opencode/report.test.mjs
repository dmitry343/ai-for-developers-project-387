import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildReport, stopReason } from './report.mjs'

const base = { sha: 'abc123', runUrl: 'https://github.test/run/1', used: '2', limit: '3' }

test('reasons of a stop', () => {
  const cases = [
    [{ result: 'success' }, null],
    [{ result: 'failure', exhausted: 'true' }, 'limit_exhausted'],
    [{ result: 'failure', exhausted: 'false', agentOutcome: 'failure', agentReason: 'timeout' }, 'timeout'],
    [{ result: 'failure', exhausted: 'false', agentOutcome: 'failure', agentReason: 'agent_failed' }, 'agent_failed'],
    [{ result: 'failure', exhausted: 'false', agentOutcome: 'failure' }, 'agent_failed'],
    [{ result: 'cancelled', exhausted: 'false', agentOutcome: 'cancelled' }, 'agent_failed'],
    [{ result: 'failure', exhausted: 'false', agentOutcome: 'skipped' }, 'infra'],
    [{ result: 'failure', agentOutcome: 'skipped' }, 'infra'],
    // The runner was lost: no outputs at all.
    [{ result: 'failure' }, 'infra'],
  ]
  for (const [input, reason] of cases) assert.equal(stopReason(input), reason, JSON.stringify(input))
})

test('a stop names the reason, the last commit, the log and the status', () => {
  const text = buildReport({ ...base, result: 'failure', agentReason: 'timeout', answer: 'Сделана половина' })
  for (const part of ['нужен человек', '`timeout`', '`abc123`', '(https://github.test/run/1)', '2 из 3', 'Сделана половина']) {
    assert.ok(text.includes(part), part)
  }
})

test('details replace the general explanation', () => {
  const fork = buildReport({ ...base, used: '', result: 'failure', detail: 'PR открыт из fork' })
  assert.match(fork, /`infra` — PR открыт из fork/)
  assert.doesNotMatch(fork, /Попытки/)
  assert.match(buildReport({ ...base, result: 'cancelled' }), /`agent_failed` — запуск отменён/)
})

test('a normal answer has no status', () => {
  const text = buildReport({ ...base, result: 'success', answer: 'Готово' })
  assert.ok(text.startsWith('Готово\n'))
  assert.doesNotMatch(text, /нужен человек/)
  assert.match(text, /2 из 3/)
})

// The real script of the step "Run OpenCode" with a fake `timeout` instead of the agent.
function runAgentStep(exitCode, events, { late = false } = {}) {
  const workflow = readFileSync(new URL('../../.github/workflows/opencode.yml', import.meta.url), 'utf8')
  const [, block] = workflow.match(/- name: Run OpenCode\n[\s\S]*? {8}run: \|\n((?: {10}.*\n|\n)+)/)
  const script = block.replace(/^ {10}/gm, '').replace('SECONDS=0', late ? 'SECONDS=2760' : 'SECONDS=0')
  const temp = mkdtempSync(join(tmpdir(), 'opencode-step-'))
  try {
    mkdirSync(join(temp, 'opencode'))
    mkdirSync(join(temp, 'bin'))
    writeFileSync(join(temp, 'opencode/prompt.md'), '')
    writeFileSync(join(temp, 'fake.ndjson'), events.map((event) => JSON.stringify(event)).join('\n'))
    writeFileSync(join(temp, 'bin/timeout'), `#!/bin/sh\ncat "$RUNNER_TEMP/fake.ndjson"\nexit ${exitCode}\n`)
    chmodSync(join(temp, 'bin/timeout'), 0o755)
    const output = join(temp, 'output')
    writeFileSync(output, '')
    const env = { PATH: `${join(temp, 'bin')}:${process.env.PATH}`, RUNNER_TEMP: temp, GITHUB_OUTPUT: output, NUMBER: '1' }
    const secrets = { OPENCODE_API_KEY: 'key-secret', GH_TOKEN: 'gh-secret', AGENT_GITHUB_TOKEN: 'agent-secret' }
    const step = spawnSync('bash', ['-eo', 'pipefail', '-c', script], { env: { ...env, ...secrets }, encoding: 'utf8' })
    const text = readFileSync(output, 'utf8')
    return {
      status: step.status,
      reason: text.match(/^reason=(.*)$/m)?.[1],
      answer: text.match(/^answer<<(.+)\n([\s\S]*)\n\1\n$/m)?.[2],
    }
  } finally {
    rmSync(temp, { recursive: true })
  }
}

const say = (text) => ({ type: 'text', part: { messageID: 'm1', text } })

test('the agent step passes the reason and the answer to the report', () => {
  assert.deepEqual(runAgentStep(0, [say('Готово')]), { status: 0, reason: undefined, answer: 'Готово' })
  assert.deepEqual(runAgentStep(124, [say('Часть')]), { status: 124, reason: 'timeout', answer: 'Часть' })
  assert.equal(runAgentStep(137, [], { late: true }).reason, 'timeout')
  assert.equal(runAgentStep(137, []).reason, 'agent_failed')
  const failed = runAgentStep(1, [{ type: 'error', error: { message: 'no credit' } }])
  assert.equal(failed.reason, 'agent_failed')
  assert.match(failed.answer, /no credit/)
})

test('secrets do not leave the agent step and a long answer fits into an environment variable', () => {
  assert.equal(runAgentStep(0, [say('a gh-secret b')]).answer, 'a *** b')
  const long = runAgentStep(0, [say('€'.repeat(70_000))]).answer
  assert.ok(Buffer.byteLength(long) <= 100_000 && long.length > 25_000)
})
