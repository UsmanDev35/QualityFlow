import { randomUUID } from 'node:crypto'
import { branchHead, dispatchWorkflow, runs, workflowReadiness, workflows } from './github.js'

const files = [
  'ci.yml',
  'compatibility.yml',
  'integration-tests.yml',
  'release.yml',
  'reusable-test.yml',
  'scheduled-checks.yml',
  'artifact-attestation.yml',
]
const operations = new Map()

export async function startQualityBatch(branch, sha) {
  if ((await branchHead(branch)) !== sha) {
    const error = new Error('Selected commit is no longer the branch HEAD. Refresh the commit list.')
    error.status = 409
    throw error
  }
  const key = `${branch}:${sha}`
  const existing = operations.get(key)
  if (existing && !existing.finished) return existing
  const [available, readiness] = await Promise.all([workflows(), workflowReadiness()])
  const operation = {
    id: randomUUID(),
    branch,
    sha,
    startedAt: new Date().toISOString(),
    finished: false,
    items: files.map((file) => {
      const workflow = available.find((item) => item.path.endsWith(`/${file}`) && item.state === 'active')
      return {
        file,
        workflowId: workflow?.id,
        name: workflow?.name || file,
        state: workflow ? 'pending' : 'unavailable',
      }
    }),
  }
  operations.set(key, operation)
  for (const item of operation.items) {
    if (item.state !== 'pending') continue
    if (item.file === 'artifact-attestation.yml' && readiness.attestation !== 'ready') {
      item.state = 'unavailable'
      item.error = readiness.attestation
      continue
    }
    try {
      const before = await runs({
        branch,
        headSha: sha,
        workflowId: item.workflowId,
        event: 'workflow_dispatch',
      })
      item.previousIds = before.items.map((run) => run.id)
      item.dispatchedAt = new Date().toISOString()
      await dispatchWorkflow(
        item.workflowId,
        item.file === 'reusable-test.yml' ? { suite: 'unit' } : {},
        branch,
        sha,
      )
      item.state = 'accepted'
    } catch (error) {
      item.state = 'dispatch_error'
      item.error = error.message
      if (error.status === 409) {
        for (const pending of operation.items.filter((other) => other.state === 'pending')) {
          pending.state = 'unavailable'
          pending.error = 'Branch HEAD changed during dispatch.'
        }
        break
      }
    }
  }
  operation.finished = operation.items.every(
    (item) => !['accepted', 'queued', 'in_progress'].includes(item.state),
  )
  if (operation.finished) operation.finishedAt = new Date().toISOString()
  return operation
}

export async function qualityBatch(id) {
  const operation = [...operations.values()].find((item) => item.id === id)
  if (!operation) {
    const error = new Error('Quality check operation not found.')
    error.status = 404
    throw error
  }
  for (const item of operation.items.filter((entry) =>
    ['accepted', 'queued', 'in_progress', 'requested', 'waiting', 'pending'].includes(entry.state),
  )) {
    const result = await runs({
      branch: operation.branch,
      headSha: operation.sha,
      workflowId: item.workflowId,
      event: 'workflow_dispatch',
    })
    const run = result.items.find(
      (candidate) =>
        candidate.workflowId === item.workflowId &&
        candidate.branch === operation.branch &&
        candidate.sha === operation.sha &&
        candidate.event === 'workflow_dispatch' &&
        !item.previousIds.includes(candidate.id) &&
        Date.parse(candidate.createdAt) >= Date.parse(item.dispatchedAt) - 5000,
    )
    if (!run) continue
    item.runId = run.id
    item.url = run.url
    item.createdAt = run.createdAt
    item.updatedAt = run.updatedAt
    item.state = run.status
    item.conclusion = run.conclusion
  }
  operation.finished = operation.items.every(
    (item) => !['accepted', 'queued', 'in_progress', 'requested', 'waiting', 'pending'].includes(item.state),
  )
  if (operation.finished && !operation.finishedAt) operation.finishedAt = new Date().toISOString()
  return operation
}
