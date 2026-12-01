import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { evaluateQuality } from './quality-engine.js'

mkdirSync('reports', { recursive: true })
for (const path of [
  'reports/eslint.json',
  'reports/vitest.json',
  'reports/audit.json',
  'reports/coverage/coverage-summary.json',
])
  rmSync(path, { force: true })
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
function run(args, timeout = 120_000) {
  const result = spawnSync(npm, args, {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    maxBuffer: 8 * 1024 * 1024,
    timeout,
  })
  if (result.error) throw result.error
  process.stdout.write(result.stdout || '')
  process.stderr.write(result.stderr || '')
  return result
}
const eslint = spawnSync(
  process.platform === 'win32' ? 'node_modules\\.bin\\eslint.cmd' : 'node_modules/.bin/eslint',
  ['apps', 'scripts', '.github/actions/quality-gate/index.js', '-f', 'json'],
  { encoding: 'utf8', shell: process.platform === 'win32', maxBuffer: 8 * 1024 * 1024 },
)
if (eslint.stdout) writeFileSync('reports/eslint.json', eslint.stdout)
else console.error('ESLint report missing:', eslint.error?.message || eslint.stderr)
run(['run', 'test:report'])
// Registry failures time out and produce a failed security check, never a pass.
const audit = run(['audit', '--json', '--fetch-retries=0', '--fetch-timeout=15000'], 25_000)
if (audit.stdout) writeFileSync('reports/audit.json', audit.stdout)
const build = run(['run', 'build'])
function read(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}
const result = evaluateQuality({
  testReport: read('reports/vitest.json'),
  coverageReport: read('reports/coverage/coverage-summary.json'),
  lintReport: read('reports/eslint.json'),
  auditReport: read('reports/audit.json'),
})
for (const check of result.checks)
  console.log(
    `${check.name}: ${check.status} (${check.actual ?? 'missing'} / ${check.threshold}) - ${check.reason}`,
  )
if (result.status !== 'passed' || build.status !== 0) process.exitCode = 1
