import { spawn } from 'node:child_process'

const children = ['api', 'dashboard', 'demo-app'].map((app) => {
  const child = spawn(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'dev', `--workspace=apps/${app}`],
    { stdio: 'inherit', shell: process.platform === 'win32' },
  )
  child.on('exit', (code) => {
    if (code && !stopping) shutdown()
  })
  return child
})
let stopping = false
function shutdown() {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
