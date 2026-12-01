import { execFileSync } from 'node:child_process'
import { mkdirSync, appendFileSync } from 'node:fs'
import { join } from 'node:path'

const event = process.argv[2]
function git(...args) {
  try {
    return execFileSync('git', args, { encoding: 'utf8', timeout: 3000 }).trim()
  } catch {
    return ''
  }
}
if (event === 'post-commit') {
  const record = {
    at: new Date().toISOString(),
    sha: git('rev-parse', '--short', 'HEAD'),
    subject: git('log', '-1', '--pretty=%s'),
  }
  mkdirSync('data', { recursive: true })
  appendFileSync(join('data', 'hook-history.jsonl'), `${JSON.stringify(record)}\n`)
} else if (event === 'post-merge') {
  const changed = git(
    'diff',
    '--name-only',
    'HEAD@{1}',
    'HEAD',
    '--',
    'package.json',
    'package-lock.json',
    'apps',
  )
  if (/package(-lock)?\.json/m.test(changed))
    console.log('Dependencies changed after merge. Review package changes and run npm install.')
} else if (event === 'post-checkout') {
  if (!git('rev-parse', '--show-toplevel')) console.log('QualityFlow: Git repository unavailable.')
  else if (!process.version.startsWith('v24.'))
    console.log('QualityFlow: Node 24 is recommended for this workspace.')
}
