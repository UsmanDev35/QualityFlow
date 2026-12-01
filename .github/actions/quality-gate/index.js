import * as core from '@actions/core'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { evaluateQuality } from '../../../scripts/quality-engine.js'

const root = process.env.GITHUB_WORKSPACE || process.cwd()
function read(path) {
  try {
    return JSON.parse(readFileSync(join(root, path), 'utf8'))
  } catch {
    return null
  }
}
function input(name) {
  const value = Number(core.getInput(name))
  if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${name} threshold.`)
  return value
}
try {
  const result = evaluateQuality(
    {
      testReport: read('reports/vitest.json'),
      coverageReport: read('reports/coverage/coverage-summary.json'),
      lintReport: read('reports/eslint.json'),
      auditReport: read('reports/audit.json'),
    },
    {
      minimumCoverage: input('minimum-coverage'),
      maximumLintErrors: input('maximum-lint-errors'),
      maximumFailedTests: input('maximum-failed-tests'),
      maximumHighVulnerabilities: input('maximum-high-vulnerabilities'),
    },
  )
  core.setOutput('status', result.status)
  core.summary.addHeading('QualityFlow Quality Gate')
  core.summary.addTable([
    [
      { data: 'Check', header: true },
      { data: 'Actual', header: true },
      { data: 'Threshold', header: true },
      { data: 'Status', header: true },
    ],
    ...result.checks.map((check) => [
      check.name,
      String(check.actual ?? 'missing'),
      String(check.threshold),
      check.status,
    ]),
  ])
  await core.summary.write()
  if (result.status !== 'passed')
    core.setFailed(
      result.checks
        .filter((check) => check.status === 'failed')
        .map((check) => `${check.name}: ${check.reason}`)
        .join('; '),
    )
} catch (error) {
  core.setFailed(error.message)
}
