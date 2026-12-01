import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolve } from 'node:path'

const exec = promisify(execFile)
const cwd = resolve(process.env.QUALITYFLOW_REPO_PATH || process.cwd())
async function git(args) {
  const { stdout } = await exec('git', args, { cwd, timeout: 5000, maxBuffer: 64 * 1024, windowsHide: true })
  return stdout.trim()
}
export async function gitStatus() {
  const [branch, porcelain, sha] = await Promise.all([
    git(['branch', '--show-current']),
    git(['status', '--short']),
    git(['rev-parse', '--verify', 'HEAD']).catch(() => null),
  ])
  return {
    branch: branch || '(detached)',
    sha,
    changedFiles: porcelain ? porcelain.split(/\r?\n/).slice(0, 100) : [],
  }
}
