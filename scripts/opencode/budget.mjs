// Budget of the interactive agent (.github/workflows/opencode.yml): three admitted runs per pull request.
// The only state is the history of GitHub Actions. Every attempt of a run (`run_attempt`) is a separate execution of
// the agent job; it has spent the budget when its step BUDGET_STEP succeeded, whatever happened to the job later.
//
// Runs in the agent job, under its concurrency group: no other run for the same pull request is past this step.
// Any error exits with a non-zero code, so the model is not called when the history cannot be read.
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const LIMIT = 3
// These three names are the format of the history. Renaming one in the workflow resets the budgets that are in use.
export const AGENT_JOB = 'opencode'
export const BUDGET_STEP = 'Check the pull request budget'
export const runTitle = (number) => `OpenCode #${number}`

const PAGE = 100

/** Whether this execution of the agent job has passed the budget check. When the history is unclear, it has. */
export function isAdmitted(job) {
  if (job.conclusion === 'skipped') return false
  const step = job.steps?.find(({ name }) => name === BUDGET_STEP)
  if (step?.conclusion) return step.conclusion === 'success'
  // Waiting for the concurrency group or for a runner.
  if (['queued', 'waiting', 'pending', 'requested'].includes(job.status)) return false
  if (step) return true
  // Cancelled in the queue (no runner) or failed before the first step (the list has only "Set up job").
  if (job.status === 'completed') return Boolean(job.runner_id) && !job.steps?.length
  return true
}

/** Admitted executions among all jobs of one run, without the execution that asks. */
export function countAdmitted(jobs, currentAttempt = null) {
  const executions = new Set()
  for (const job of jobs) {
    if (job.name !== AGENT_JOB || job.run_attempt === currentAttempt || !isAdmitted(job)) continue
    // "Re-run failed jobs" copies the jobs it does not repeat into the new attempt under new IDs.
    // A copy keeps the start time and the runner of the original.
    executions.add(`${job.started_at} ${job.runner_id}`)
  }
  return executions.size
}

/** Counts the attempts spent on the pull request before this one. `get` requests a path of the repository API. */
export async function countSpent({ get, repository, workflow, number, runId, runAttempt }) {
  const { created_at: openedAt } = await get(`pulls/${number}`)

  // The own run is always inspected: its earlier attempts count even if the list is late.
  const runs = new Set([runId])
  // Newest first. No `created` or `event` filters: with them GitHub returns at most 1000 runs, and comments of
  // other people, which create skipped runs, could push the spent attempts out of the result.
  for (let page = 1; ; page++) {
    const { workflow_runs: list } = await get(`actions/workflows/${workflow}/runs?per_page=${PAGE}&page=${page}`)
    for (const run of list) {
      // A fork may run its own copy of the workflow on a review comment and name the run as it likes.
      if (run.display_title !== runTitle(number) || run.head_repository?.full_name !== repository) continue
      if (run.conclusion !== 'skipped') runs.add(run.id)
    }
    if (list.length < PAGE || list.at(-1).created_at < openedAt) break
  }

  let spent = 0
  for (const id of runs) {
    const jobs = []
    for (let page = 1; ; page++) {
      const { jobs: list } = await get(`actions/runs/${id}/jobs?filter=all&per_page=${PAGE}&page=${page}`)
      jobs.push(...list)
      if (list.length < PAGE) break
    }
    spent += countAdmitted(jobs, id === runId ? runAttempt : null)
  }
  return spent
}

/** GET with retries: a short failure of the API must not turn away a command. `deadline` limits all requests together. */
export function client({ url, repository, token, fetch = globalThis.fetch, delay = 2000, deadline }) {
  return async (path) => {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetch(`${url}/repos/${repository}/${path}`, {
          headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}` },
          signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(deadline ? [deadline] : [])]),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return await response.json()
      } catch (error) {
        if (attempt === 3 || deadline?.aborted) {
          // `fetch` keeps the real reason of a network error in `cause`.
          throw new Error(`GET ${path}: ${error.cause?.code ?? error.message}`, { cause: error })
        }
        await new Promise((resolve) => setTimeout(resolve, delay * attempt))
      }
    }
  }
}

/** The step itself. Returns whether the run is admitted; every refusal leaves its reason in the outputs. */
export async function main(env, options = {}) {
  const repository = env.GITHUB_REPOSITORY
  // Shorter than the limit of the step (3 minutes), so a slow API leaves a reason too.
  const deadline = AbortSignal.timeout(120_000)
  const input = {
    get: client({ url: env.GITHUB_API_URL, repository, token: env.GH_TOKEN, deadline, ...options }),
    repository,
    // owner/repo/.github/workflows/opencode.yml@refs/heads/main
    workflow: env.GITHUB_WORKFLOW_REF.split('@')[0].split('/').at(-1),
    number: Number(env.NUMBER),
    runId: Number(env.GITHUB_RUN_ID),
    runAttempt: Number(env.GITHUB_RUN_ATTEMPT),
  }
  let spent
  try {
    spent = await countSpent(input)
  } catch (error) {
    const message = String(error.message).replace(/\s+/g, ' ')
    appendFileSync(env.GITHUB_OUTPUT, `detail=не удалось прочитать историю запусков GitHub Actions (${message})\n`)
    console.log(`::error::Cannot read the history of runs: ${message}`)
    return false
  }
  const admitted = spent < LIMIT
  const used = admitted ? spent + 1 : spent
  appendFileSync(env.GITHUB_OUTPUT, `exhausted=${!admitted}\nused=${used}\nlimit=${LIMIT}\n`)
  if (admitted) {
    console.log(`Admitted: attempt ${used} of ${LIMIT} for pull request #${env.NUMBER}`)
  } else {
    console.log(`::error::The budget of pull request #${env.NUMBER} is exhausted: ${spent} of ${LIMIT} attempts`)
  }
  return admitted
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!(await main(process.env))) process.exitCode = 1
}
