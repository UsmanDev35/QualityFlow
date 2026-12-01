import { spawnSync } from 'node:child_process'

const result = spawnSync('gitleaks', ['git', '--staged', '--redact', '--no-banner'], {
  stdio: 'inherit',
  shell: false,
})
if (result.error?.code === 'ENOENT') {
  console.error('Gitleaks is required for pre-commit checks. Install the Gitleaks CLI and retry.')
  process.exitCode = 1
} else if (result.error) {
  console.error(`Unable to run Gitleaks: ${result.error.message}`)
  process.exitCode = 1
} else {
  process.exitCode = result.status ?? 1
}
