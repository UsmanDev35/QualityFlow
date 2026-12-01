export function evaluateQuality({ testReport, coverageReport, lintReport, auditReport }, policy = {}) {
  const minimumCoverage = policy.minimumCoverage ?? 80
  const maximumLintErrors = policy.maximumLintErrors ?? 0
  const maximumFailedTests = policy.maximumFailedTests ?? 0
  const maximumHighVulnerabilities = policy.maximumHighVulnerabilities ?? 0
  const specs = [
    [
      'tests',
      testReport,
      'reports/vitest.json',
      maximumFailedTests,
      (report) =>
        report.numTotalTests > 0
          ? Math.max(report.numFailedTests, report.success === false ? 1 : 0)
          : undefined,
      (actual, threshold) => actual <= threshold,
    ],
    [
      'coverage',
      coverageReport,
      'reports/coverage/coverage-summary.json',
      minimumCoverage,
      (report) => report.total.lines.pct,
      (actual, threshold) => actual >= threshold,
    ],
    [
      'lint',
      lintReport,
      'reports/eslint.json',
      maximumLintErrors,
      (report) =>
        Array.isArray(report) && report.length
          ? report.reduce((sum, file) => sum + file.errorCount, 0)
          : undefined,
      (actual, threshold) => actual <= threshold,
    ],
    [
      'security',
      auditReport,
      'reports/audit.json',
      maximumHighVulnerabilities,
      (report) => report.metadata.vulnerabilities.high + report.metadata.vulnerabilities.critical,
      (actual, threshold) => actual <= threshold,
    ],
  ]
  const checks = specs.map(([name, report, source, threshold, select, compare]) => {
    let actual
    try {
      actual = select(report)
    } catch {
      actual = undefined
    }
    const valid = Number.isFinite(actual) && actual >= 0
    const passed = valid && compare(actual, threshold)
    return {
      name,
      source,
      threshold,
      actual: valid ? actual : null,
      status: passed ? 'passed' : 'failed',
      reason: valid
        ? passed
          ? 'Threshold satisfied.'
          : `Actual ${actual} does not meet ${threshold}.`
        : 'Required report missing or malformed.',
    }
  })
  return { status: checks.every((check) => check.status === 'passed') ? 'passed' : 'failed', checks }
}
