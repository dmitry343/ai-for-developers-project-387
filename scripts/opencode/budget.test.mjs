import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { AGENT_JOB, BUDGET_STEP, LIMIT, client, countAdmitted, countSpent, isAdmitted, main, runTitle } from './budget.mjs'
import { buildReport } from './report.mjs'

const repository = 'owner/repo'
const workflow = readFileSync(new URL('../../.github/workflows/opencode.yml', import.meta.url), 'utf8')
let clock = 0

/** One execution of the agent job as the jobs API shows it. `budget` is the conclusion of the budget step. */
function job(attempt, { budget = 'success', conclusion = 'success', ...rest } = {}) {
  clock++
  return {
    name: AGENT_JOB,
    run_attempt: attempt,
    status: 'completed',
    conclusion,
    started_at: `start-${clock}`,
    runner_id: clock,
    steps: [{ name: 'Set up job', conclusion: 'success' }, { name: BUDGET_STEP, status: 'completed', conclusion: budget }],
    ...rest,
  }
}

const queued = (attempt) => job(attempt, { status: 'queued', conclusion: null, runner_id: null, steps: [] })

function run(id, number, jobs, rest = {}) {
  return {
    id,
    display_title: runTitle(number),
    head_repository: { full_name: repository },
    event: 'issue_comment',
    conclusion: 'success',
    created_at: '2026-01-02T00:00:00Z',
    jobs,
    ...rest,
  }
}

function github(runs, pulls = {}) {
  const page = (list, url) => list.slice((url.searchParams.get('page') - 1) * 100).slice(0, 100)
  return async (path) => {
    const url = new URL(path, 'https://api.test/')
    if (url.pathname.startsWith('/pulls/')) return { created_at: pulls.openedAt ?? '2026-01-01T00:00:00Z' }
    const id = url.pathname.match(/^\/actions\/runs\/(\d+)\/jobs$/)?.[1]
    if (id) return { jobs: page(runs.find((item) => item.id === Number(id))?.jobs ?? [], url) }
    assert.equal(url.pathname, '/actions/workflows/opencode.yml/runs')
    return { workflow_runs: page(runs, url) }
  }
}

const spent = (runs, { number = 12, runId = 999, runAttempt = 1, ...pulls } = {}) =>
  countSpent({ get: github(runs, pulls), repository, workflow: 'opencode.yml', number, runId, runAttempt })

test('counts commands from the conversation and from diff lines together', async () => {
  const runs = [run(2, 12, [job(1)], { event: 'pull_request_review_comment' }), run(1, 12, [job(1)])]
  assert.equal(await spent(runs), 2)
})

test('the fourth run is over the limit, refused runs spend nothing more', async () => {
  const refused = run(4, 12, [job(1, { budget: 'failure', conclusion: 'failure' })])
  const runs = [refused, run(3, 12, [job(1)]), run(2, 12, [job(1)]), run(1, 12, [job(1)])]
  assert.equal(await spent(runs), LIMIT)
})

test('a new pull request and issues have nothing to do with the budget', async () => {
  const issue = run(2, 7, [job(1, { budget: 'skipped' })])
  const runs = [issue, run(1, 12, [job(1)]), run(3, 1, [job(1)]), run(4, 120, [job(1)])]
  assert.equal(await spent(runs, { number: 13 }), 0)
  assert.equal(await spent(runs, { number: 7 }), 0)
  assert.equal(await spent(runs), 1)
})

test('a full re-run spends an attempt', async () => {
  const runs = [run(5, 12, [job(1), job(2), job(3, { status: 'in_progress', conclusion: null })])]
  assert.equal(await spent(runs, { runId: 5, runAttempt: 3 }), 2)
})

test('the earlier attempts of the own run count even when the list of runs does not have it yet', async () => {
  const get = github([run(5, 12, [job(1), job(2)])])
  const late = async (path) => (path.startsWith('actions/workflows/') ? { workflow_runs: [] } : get(path))
  const input = { get: late, repository, workflow: 'opencode.yml', number: 12, runId: 5, runAttempt: 2 }
  assert.equal(await countSpent(input), 1)
})

test('a copy of the job made by "Re-run failed jobs" is not a new attempt', () => {
  const original = job(1)
  assert.equal(countAdmitted([original, { ...original, id: 2, run_attempt: 2 }, { ...original, id: 3, run_attempt: 3 }]), 1)
})

test('cancelled, timed out and failed runs spend an attempt once admitted', () => {
  for (const conclusion of ['cancelled', 'timed_out', 'failure']) assert.ok(isAdmitted(job(1, { conclusion })), conclusion)
})

test('runs stopped before the admission spend nothing', () => {
  assert.equal(isAdmitted(queued(1)), false)
  assert.equal(isAdmitted(job(1, { conclusion: 'cancelled', runner_id: 0, steps: [] })), false)
  assert.equal(isAdmitted(job(1, { conclusion: 'cancelled', budget: 'cancelled' })), false)
  assert.equal(isAdmitted(job(1, { conclusion: 'failure', budget: 'skipped' })), false)
  assert.equal(isAdmitted(job(1, { conclusion: 'failure', steps: [{ name: 'Set up job', conclusion: 'failure' }] })), false)
  assert.equal(isAdmitted(job(1, { conclusion: 'skipped', steps: [] })), false)
})

test('an unclear history counts as spent', () => {
  const step = { name: BUDGET_STEP, status: 'in_progress', conclusion: null }
  assert.ok(isAdmitted(job(1, { status: 'in_progress', conclusion: null, steps: [step] })))
  assert.ok(isAdmitted(job(1, { status: 'in_progress', conclusion: null, steps: [] })))
  // The runner was lost together with the list of steps.
  assert.ok(isAdmitted(job(1, { conclusion: 'failure', steps: [] })))
})

test('parallel commands get exactly the attempts that are left', async () => {
  // GitHub runs the agent jobs of one pull request one by one; the others wait in the queue.
  const runs = Array.from({ length: 6 }, (_, i) => run(6 - i, 12, [queued(1)], { conclusion: null }))
  const admitted = []
  for (const current of runs.toReversed()) {
    const ok = (await spent(runs, { runId: current.id })) < LIMIT
    if (ok) admitted.push(current.id)
    current.jobs = [job(1, ok ? {} : { budget: 'failure', conclusion: 'failure' })]
  }
  assert.deepEqual(admitted, [1, 2, 3])
})

test('comments of other people do not push spent attempts out of the history', async () => {
  const noise = Array.from({ length: 1500 }, (_, i) => run(5000 + i, 12, [], { conclusion: 'skipped' }))
  assert.equal(await spent([...noise, run(1, 12, [job(1)])]), 1)
})

test('reading stops at runs older than the pull request', async () => {
  const old = Array.from({ length: 300 }, (_, i) => run(5000 + i, 1, [], { created_at: '2025-01-01T00:00:00Z' }))
  const get = github([run(1, 12, [job(1)]), ...old])
  const pages = []
  const spy = (path) => (path.startsWith('actions/workflows/') && pages.push(path), get(path))
  assert.equal(await countSpent({ get: spy, repository, workflow: 'opencode.yml', number: 12, runId: 9, runAttempt: 1 }), 1)
  assert.equal(pages.length, 1)
})

test('a fork cannot spend the budget of another pull request', async () => {
  assert.equal(await spent([run(1, 12, [job(1)], { head_repository: { full_name: 'other/repo' } })]), 0)
  assert.equal(await spent([run(1, 12, [job(1)], { head_repository: null })]), 0)
})

test('the API client retries and then fails', async () => {
  let calls = 0
  const options = { url: 'https://api.test', repository, token: 't', delay: 0 }
  const flaky = client({ ...options, fetch: async () => (++calls < 3 ? { ok: false, status: 502 } : { ok: true, json: () => 1 }) })
  assert.equal(await flaky('x'), 1)
  await assert.rejects(client({ ...options, fetch: async () => ({ ok: false, status: 403 }) })('x'), /HTTP 403/)
})

test('an unreadable history refuses the run and the report names the cause', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'opencode-budget-'))
  const network = Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } })
  const failures = {
    'HTTP 403': async () => ({ ok: false, status: 403 }),
    ECONNRESET: () => Promise.reject(network),
  }
  try {
    for (const [cause, fetch] of Object.entries(failures)) {
      const output = join(temp, cause)
      const env = {
        GITHUB_API_URL: 'https://api.test',
        GITHUB_REPOSITORY: repository,
        GITHUB_WORKFLOW_REF: `${repository}/.github/workflows/opencode.yml@refs/heads/main`,
        GITHUB_RUN_ID: '1',
        GITHUB_RUN_ATTEMPT: '1',
        GITHUB_OUTPUT: output,
        NUMBER: '12',
      }
      assert.equal(await main(env, { fetch, delay: 0 }), false)
      const [, detail] = readFileSync(output, 'utf8').match(/^detail=(.+)\n$/)
      const text = buildReport({ result: 'failure', agentOutcome: 'skipped', detail, sha: 'abc', runUrl: 'url' })
      assert.match(text, /`infra` — не удалось прочитать историю запусков GitHub Actions/)
      assert.ok(text.includes(cause), text)
    }
  } finally {
    rmSync(temp, { recursive: true })
  }
  assert.ok(workflow.includes('steps.budget.outputs.detail'))
})

test('the workflow keeps the contract of the history', () => {
  const code = workflow.replace(/^ *#.*\n/gm, '')
  const [, agent] = code.match(/\n {2}opencode:\n([\s\S]*?)\n {2}report:\n/)
  const at = (text) => {
    const index = agent.indexOf(text)
    assert.ok(index >= 0, text)
    return index
  }
  assert.match(workflow, /\nrun-name: "OpenCode #\$\{\{ github\.event\.issue\.number \|\| github\.event\.pull_request\.number \}\}"\n/)
  assert.equal(AGENT_JOB, 'opencode')
  // `name:` of the job would replace its ID in the history.
  assert.doesNotMatch(agent, /^ {4}name:/m)
  at('group: opencode-${{ github.event.issue.number || github.event.pull_request.number }}')
  at('cancel-in-progress: false')
  at('queue: max')
  assert.ok(at(`- name: ${BUDGET_STEP}\n`) < at('- name: Run OpenCode\n'))
  assert.ok(at('- name: Check the working copy\n') < at('- name: Run OpenCode\n'))
  // Nothing after a refused check may run: no status functions and no ignored failures.
  assert.doesNotMatch(agent, /continue-on-error|always\(\)|!cancelled\(\)|failure\(\)/)
  // The limits of the steps fire before the limit of the job.
  const limits = [...agent.matchAll(/^( +)timeout-minutes: (\d+)$/gm)]
  const total = (indent) => limits.filter(([, i]) => i.length === indent).reduce((sum, [, , n]) => sum + Number(n), 0)
  assert.equal(limits.filter(([, i]) => i.length === 8).length, agent.match(/^ {6}- name:/gm).length)
  assert.ok(total(8) < total(4), `${total(8)} < ${total(4)}`)
})
