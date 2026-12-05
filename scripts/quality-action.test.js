import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const actionDirectory = fileURLToPath(new URL('../.github/actions/quality-gate/', import.meta.url))
const actionFile = join(actionDirectory, 'dist', 'index.js')

function runAction(failedTests = 0) {
  const workspace = mkdtempSync(join(tmpdir(), 'qualityflow-action-'))
  const reports = join(workspace, 'reports')
  mkdirSync(join(reports, 'coverage'), { recursive: true })
  writeFileSync(
    join(reports, 'vitest.json'),
    JSON.stringify({ numTotalTests: 1, numFailedTests: failedTests, success: failedTests === 0 }),
  )
  writeFileSync(
    join(reports, 'coverage', 'coverage-summary.json'),
    JSON.stringify({ total: { lines: { pct: 80 } } }),
  )
  writeFileSync(join(reports, 'eslint.json'), JSON.stringify([{ errorCount: 0 }]))
  writeFileSync(
    join(reports, 'audit.json'),
    JSON.stringify({ metadata: { vulnerabilities: { high: 0, critical: 0 } } }),
  )

  const output = join(workspace, 'output.txt')
  const summary = join(workspace, 'summary.md')
  writeFileSync(output, '')
  writeFileSync(summary, '')
  const result = spawnSync(process.execPath, [actionFile], {
    cwd: workspace,
    encoding: 'utf8',
    env: {
      ...process.env,
      'INPUT_MINIMUM-COVERAGE': '80',
      'INPUT_MAXIMUM-LINT-ERRORS': '0',
      'INPUT_MAXIMUM-FAILED-TESTS': '0',
      'INPUT_MAXIMUM-HIGH-VULNERABILITIES': '0',
      GITHUB_WORKSPACE: workspace,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
    },
  })

  return {
    result,
    output: existsSync(output) ? readFileSync(output, 'utf8') : '',
    summary: existsSync(summary) ? readFileSync(summary, 'utf8') : '',
    cleanup: () => rmSync(workspace, { recursive: true, force: true }),
  }
}

test('bundled action runs as the declared Node 24 ES module', () => {
  const action = readFileSync(join(actionDirectory, 'action.yml'), 'utf8')
  const packageConfig = JSON.parse(readFileSync(join(actionDirectory, 'dist', 'package.json'), 'utf8'))

  assert.match(action, /using:\s*node24/)
  assert.match(action, /main:\s*dist\/index\.js/)
  assert.equal(packageConfig.type, 'module')
  assert.match(readFileSync(actionFile, 'utf8'), /^\s*import\s/m)
})

test('bundled action passes when controlled reports meet policy', (t) => {
  const run = runAction()
  t.after(run.cleanup)

  assert.ifError(run.result.error)
  assert.equal(run.result.status, 0, `${run.result.stdout}\n${run.result.stderr}`)
  assert.match(run.output, /^status<<[^\r\n]+\r?\npassed\r?\n/m)
  assert.match(run.summary, /QualityFlow Quality Gate/)
})

test('bundled action fails and reports a policy violation', (t) => {
  const run = runAction(1)
  t.after(run.cleanup)

  assert.ifError(run.result.error)
  assert.equal(run.result.status, 1)
  assert.match(run.output, /^status<<[^\r\n]+\r?\nfailed\r?\n/m)
  assert.match(`${run.result.stdout}\n${run.result.stderr}`, /tests: Actual 1/)
  assert.match(run.summary, /QualityFlow Quality Gate/)
})
