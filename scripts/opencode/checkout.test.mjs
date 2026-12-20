// The agent must get every file and the whole history although its job has two checkouts.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { pathToFileURL } from 'node:url'

const workflow = readFileSync(new URL('../../.github/workflows/opencode.yml', import.meta.url), 'utf8')
// Without the settings of the person and of the Git hook that may run this test.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
Object.assign(env, { GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' })

let temp
let origin

function git(cwd, ...args) {
  return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, env, encoding: 'utf8', stdio: 'pipe' })
}

before(() => {
  temp = mkdtempSync(join(tmpdir(), 'opencode-checkout-'))
  origin = join(temp, 'origin')
  mkdirSync(join(origin, 'scripts/opencode'), { recursive: true })
  mkdirSync(join(origin, 'backend'))
  git(origin, 'init', '-q', '-b', 'main')
  git(origin, 'config', 'uploadpack.allowFilter', 'true')
  git(origin, 'config', 'uploadpack.allowAnySHA1InWant', 'true')
  writeFileSync(join(origin, 'scripts/opencode/budget.mjs'), '// budget\n')
  for (const version of ['old', 'new']) {
    writeFileSync(join(origin, 'backend/app.php'), version)
    git(origin, 'add', '.')
    git(origin, 'commit', '-q', '-m', version)
  }
})

after(() => rmSync(temp, { recursive: true, force: true }))

/** `with` of a checkout step of the workflow. */
function inputs(name) {
  const [, block] = workflow.match(new RegExp(`- name: ${name}\\n[\\s\\S]*?uses: actions/checkout@.*\\n {8}with:\\n((?: {10}.*\\n)+)`))
  return Object.fromEntries([...block.matchAll(/^ {10}([\w-]+): (.+)$/gm)].map(([, key, value]) => [key, value]))
}

/** The Git commands of the pinned actions/checkout (git-source-provider.ts), without authentication. */
function checkout(workspace, input) {
  const directory = join(workspace, input.path ?? '.')
  const sparse = input['sparse-checkout']
  mkdirSync(directory, { recursive: true })
  if (!existsSync(join(directory, '.git'))) {
    for (const item of readdirSync(directory)) rmSync(join(directory, item), { recursive: true })
    git(directory, 'init', '-q')
    git(directory, 'remote', 'add', 'origin', pathToFileURL(origin).href)
  }
  const full = input['fetch-depth'] === '0'
  const shallow = full && git(directory, 'rev-parse', '--is-shallow-repository').trim() === 'true'
  const depth = full ? (shallow ? ['--unshallow'] : []) : ['--depth=1']
  const filter = sparse ? ['--filter=blob:none'] : []
  git(directory, 'fetch', '-q', ...filter, ...depth, 'origin', '+refs/heads/*:refs/remotes/origin/*')
  git(directory, 'sparse-checkout', ...(sparse ? ['set', sparse] : ['disable']))
  git(directory, 'checkout', '-q', '--force', '-B', 'main', 'refs/remotes/origin/main')
}

/** The real script of the step "Check the working copy". */
function checkCopy(workspace) {
  const [, block] = workflow.match(/- name: Check the working copy\n[\s\S]*? {8}run: \|\n((?: {10}.*\n)+)/)
  const output = `${workspace}.output`
  writeFileSync(output, '')
  const script = block.replace(/^ {10}/gm, '')
  const step = spawnSync('bash', ['-eo', 'pipefail', '-c', script], {
    cwd: workspace,
    env: { ...env, GITHUB_OUTPUT: output },
    encoding: 'utf8',
  })
  return { status: step.status, detail: readFileSync(output, 'utf8') }
}

test('the checkouts of the workflow give the agent all files and the whole history', () => {
  const workspace = join(temp, 'workflow')
  checkout(workspace, inputs('Checkout the budget script'))
  checkout(workspace, inputs('Checkout repository'))
  assert.equal(readFileSync(join(workspace, 'backend/app.php'), 'utf8'), 'new')
  const missing = git(workspace, 'rev-list', '--objects', '--all', '--missing=print').match(/^\?/gm) ?? []
  assert.equal(missing.length, 0, 'objects of the history are missing')
  assert.ok(!existsSync(join(workspace, '.opencode-budget')))
  assert.deepEqual(checkCopy(workspace), { status: 0, detail: '' })
})

test('the workflow stops when both checkouts share a directory', () => {
  const workspace = join(temp, 'shared')
  checkout(workspace, { 'sparse-checkout': 'scripts/opencode' })
  checkout(workspace, { 'fetch-depth': '0' })
  const { status, detail } = checkCopy(workspace)
  assert.equal(status, 1)
  assert.match(detail, /^detail=неполная рабочая копия: нет файлов — 0, объектов истории — [1-9]/)
})

test('the workflow stops when the working copy is still sparse or a file is absent', () => {
  const sparse = join(temp, 'sparse')
  checkout(sparse, { 'sparse-checkout': 'scripts/opencode' })
  assert.match(checkCopy(sparse).detail, /нет файлов — 1/)

  const absent = join(temp, 'absent')
  checkout(absent, { 'fetch-depth': '0' })
  assert.equal(checkCopy(absent).status, 0)
  rmSync(join(absent, 'backend/app.php'))
  assert.match(checkCopy(absent).detail, /нет файлов — 1, объектов истории — 0/)
})
