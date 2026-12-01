import { describe, expect, it } from 'vitest'
import { evaluateQuality } from '../../../scripts/quality-engine.js'

const reports = {
  testReport: { numTotalTests: 3, numFailedTests: 0, success: true },
  coverageReport: { total: { lines: { pct: 80 } } },
  lintReport: [{ errorCount: 0 }],
  auditReport: { metadata: { vulnerabilities: { high: 0, critical: 0 } } },
}
describe('quality gate', () => {
  it('passes on policy boundaries', () => expect(evaluateQuality(reports).status).toBe('passed'))
  it('fails closed on missing reports', () => {
    const result = evaluateQuality({ ...reports, auditReport: null })
    expect(result.status).toBe('failed')
    expect(result.checks.find((check) => check.name === 'security').reason).toMatch(/missing/)
  })
  it('blocks failed tests, low coverage, lint errors and high vulnerabilities', () => {
    const actual = evaluateQuality({
      testReport: { numTotalTests: 3, numFailedTests: 1, success: false },
      coverageReport: { total: { lines: { pct: 79.9 } } },
      lintReport: [{ errorCount: 1 }],
      auditReport: { metadata: { vulnerabilities: { high: 1, critical: 0 } } },
    })
    expect(actual.checks.every((check) => check.status === 'failed')).toBe(true)
  })
})
