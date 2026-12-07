import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../src/services/github.js', () => ({
  branchHead: vi.fn(),
  dispatchWorkflow: vi.fn(),
  runs: vi.fn(),
  workflowReadiness: vi.fn(),
  workflows: vi.fn(),
}))
import * as github from '../src/services/github.js'
import { startQualityBatch, qualityBatch } from '../src/services/quality-batch.js'

const sha = 'a'.repeat(40)
const files = [
  'ci.yml',
  'compatibility.yml',
  'integration-tests.yml',
  'release.yml',
  'reusable-test.yml',
  'scheduled-checks.yml',
  'artifact-attestation.yml',
]
const definitions = files.map((file, index) => ({
  id: index + 100,
  name: file,
  path: `.github/workflows/${file}`,
  state: 'active',
}))
const newRun = (workflowId, id, overrides = {}) => ({
  id,
  workflowId,
  branch: 'main',
  sha,
  event: 'workflow_dispatch',
  createdAt: new Date().toISOString(),
  status: 'completed',
  conclusion: 'success',
  url: `https://example.test/runs/${id}`,
  ...overrides,
})
beforeEach(() => {
  vi.clearAllMocks()
  github.branchHead.mockResolvedValue(sha)
  github.workflowReadiness.mockResolvedValue({ attestation: 'ready' })
  github.workflows.mockResolvedValue(definitions)
  github.runs.mockResolvedValue({ items: [] })
  github.dispatchWorkflow.mockResolvedValue({ accepted: true })
})

describe('quality check batch', () => {
  it('rejects a historical commit before any dispatch', async () => {
    github.branchHead.mockResolvedValueOnce('b'.repeat(40))
    await expect(startQualityBatch('main', sha)).rejects.toMatchObject({ status: 409 })
    expect(github.dispatchWorkflow).not.toHaveBeenCalled()
  })
  it('waits for seven distinct workflow runs and excludes old or mismatched executions', async () => {
    github.runs.mockImplementation(async ({ workflowId }) => ({
      items: [newRun(workflowId, workflowId + 900)],
    }))
    const first = await startQualityBatch('main', sha)
    expect((await startQualityBatch('main', sha)).id).toBe(first.id)
    expect(github.dispatchWorkflow).toHaveBeenCalledTimes(7)
    const waiting = await qualityBatch(first.id)
    expect(waiting.finished).toBe(false)
    expect(waiting.items.every((item) => item.runId === undefined && item.state === 'accepted')).toBe(true)

    github.runs.mockImplementation(async ({ workflowId }) => ({
      items: [
        newRun(999, 47699922257),
        newRun(workflowId, workflowId + 900),
        newRun(workflowId, workflowId + 1000, { event: 'push' }),
        newRun(workflowId, workflowId + 1100, { branch: 'develop' }),
        newRun(workflowId, workflowId + 1200, { sha: 'b'.repeat(40) }),
        newRun(workflowId, workflowId + 1300, { createdAt: '2020-01-01T00:00:00Z' }),
        newRun(workflowId, workflowId + 2000),
      ],
    }))
    const result = await qualityBatch(first.id)
    expect(result.items.map((item) => item.runId)).toEqual([2100, 2101, 2102, 2103, 2104, 2105, 2106])
    expect(new Set(result.items.map((item) => item.url)).size).toBe(7)
    expect(result.finished).toBe(true)
    const again = await startQualityBatch('main', sha)
    expect(again.id).not.toBe(first.id)
    expect(github.dispatchWorkflow).toHaveBeenCalledTimes(14)
  })
  it('reports individual dispatch errors without marking them successful', async () => {
    github.dispatchWorkflow.mockRejectedValueOnce(new Error('GitHub rejected dispatch'))
    const result = await startQualityBatch('feature/error-case', sha)
    expect(result.items[0]).toMatchObject({ state: 'dispatch_error', error: 'GitHub rejected dispatch' })
  })
})
