import express from 'express'
import { randomUUID, createHash, timingSafeEqual } from 'node:crypto'
import { listTasks, updateTasks } from './repositories/tasks.js'
import { validateTask } from './validators/task.js'
import {
  configured,
  githubConnection,
  workflows,
  branches,
  commits,
  runs,
  jobs,
  runDetails,
  artifacts,
  releases,
  deployments,
  dispatchWorkflow,
  workflowReadiness,
  rerun,
  cancel,
} from './services/github.js'
import { startQualityBatch, qualityBatch } from './services/quality-batch.js'
import { gitStatus } from './services/git.js'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { evaluateQuality } from '../../../scripts/quality-engine.js'

export const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '16kb' }))
const ok = (res, data, status = 200) => res.status(status).json({ data })
const fail = (res, message, status = 400, errors) =>
  res.status(status).json({ error: { message, ...(errors && { details: errors }) } })

app.get('/api/health', (_req, res) => ok(res, { status: 'ok', service: 'qualityflow-api' }))
function remote(handler) {
  return async (req, res, next) => {
    if (!configured) return fail(res, 'GitHub connection is not configured.', 503)
    try {
      ok(res, await handler(req))
    } catch (error) {
      next(error)
    }
  }
}
app.get('/api/github/connection', async (_req, res, next) => {
  try {
    ok(res, await githubConnection())
  } catch (error) {
    next(error)
  }
})
app.get(
  '/api/workflows',
  remote(() => workflows()),
)
app.get(
  '/api/workflow-readiness',
  remote(() => workflowReadiness()),
)
function pageNumber(value) {
  const page = Number(value || 1)
  if (!Number.isInteger(page) || page < 1 || page > 10000) {
    const error = new Error('Invalid page number.')
    error.status = 400
    throw error
  }
  return page
}
app.get(
  '/api/branches',
  remote((req) => branches(pageNumber(req.query.page))),
)
app.get(
  '/api/commits',
  remote((req) => {
    const branch = String(req.query.branch || '')
    if (!branch || branch.length > 255) {
      const error = new Error('A valid branch is required.')
      error.status = 400
      throw error
    }
    return commits(branch, pageNumber(req.query.page))
  }),
)
function requireOperator(req, res, next) {
  const expected = process.env.QUALITYFLOW_OPERATOR_KEY
  if (!expected || expected.length < 16) return fail(res, 'Operator authorization is not configured.', 503)
  let supplied = req.get('x-qualityflow-operator-key') || ''
  const encoded = req.get('x-qualityflow-operator-key-encoded')
  if (encoded !== undefined) {
    try {
      supplied = decodeURIComponent(encoded)
    } catch {
      return fail(res, 'Operator authorization failed.', 403)
    }
  }
  const digest = (text) => createHash('sha256').update(text).digest()
  if (!timingSafeEqual(digest(supplied), digest(expected)))
    return fail(res, 'Operator authorization failed.', 403)
  next()
}
app.post('/api/workflows/:id/dispatch', requireOperator, async (req, res, next) => {
  if (!configured) return fail(res, 'GitHub connection is not configured.', 503)
  if (!/^[1-9]\d{0,15}$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id)))
    return fail(res, 'Invalid workflow ID.', 400)
  const choices = {
    environment: ['local', 'staging'],
    suite: ['unit', 'integration', 'component', 'coverage'],
  }
  const inputs = req.body?.inputs ?? {}
  const branch = req.body?.branch
  const sha = req.body?.sha
  if (
    typeof branch !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$/.test(branch) ||
    typeof sha !== 'string' ||
    !/^[a-f\d]{40}$/i.test(sha)
  )
    return fail(res, 'A valid selected branch and full commit SHA are required.', 422)
  if (
    !inputs ||
    typeof inputs !== 'object' ||
    Array.isArray(inputs) ||
    Object.keys(inputs).some((key) => !choices[key] || !choices[key].includes(inputs[key]))
  )
    return fail(res, 'Invalid workflow inputs.', 422)
  try {
    ok(res, await dispatchWorkflow(Number(req.params.id), inputs, branch, sha), 202)
  } catch (error) {
    next(error)
  }
})
app.post('/api/quality-checks/run-all', requireOperator, async (req, res, next) => {
  if (!configured) return fail(res, 'GitHub connection is not configured.', 503)
  const { branch, sha } = req.body || {}
  if (
    typeof branch !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}$/.test(branch) ||
    typeof sha !== 'string' ||
    !/^[a-f\d]{40}$/i.test(sha)
  )
    return fail(res, 'A valid selected branch and full commit SHA are required.', 422)
  try {
    ok(res, await startQualityBatch(branch, sha), 202)
  } catch (error) {
    next(error)
  }
})
app.get(
  '/api/quality-checks/:id',
  remote((req) => qualityBatch(req.params.id)),
)
app.get(
  '/api/runs',
  remote((req) => {
    const branch = req.query.branch ? String(req.query.branch) : undefined
    const headSha = req.query.head_sha ? String(req.query.head_sha) : undefined
    const workflowId = req.query.workflow_id ? String(req.query.workflow_id) : undefined
    const status = req.query.status ? String(req.query.status) : 'all'
    if (branch?.length > 255 || (headSha && !/^[a-f\d]{7,40}$/i.test(headSha))) {
      const error = new Error('Invalid branch or commit filter.')
      error.status = 400
      throw error
    }
    if (!['all', 'queued', 'in_progress', 'completed'].includes(status)) {
      const error = new Error('Invalid workflow status filter.')
      error.status = 400
      throw error
    }
    if (workflowId && !/^[1-9]\d{0,15}$/.test(workflowId)) {
      const error = new Error('Invalid workflow ID.')
      error.status = 400
      throw error
    }
    return runs({ branch, headSha, workflowId, status, page: pageNumber(req.query.page) })
  }),
)
function runId(req) {
  if (!/^[1-9]\d{0,15}$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
    const error = new Error('Invalid run ID.')
    error.status = 400
    throw error
  }
  return Number(req.params.id)
}
app.get(
  '/api/runs/:id',
  remote((req) => runDetails(runId(req))),
)
app.get(
  '/api/runs/:id/jobs',
  remote((req) => {
    return jobs(runId(req))
  }),
)
app.get(
  '/api/runs/:id/artifacts',
  remote((req) => artifacts(runId(req))),
)
app.post(
  '/api/runs/:id/rerun',
  requireOperator,
  remote((req) => rerun(runId(req))),
)
app.post(
  '/api/runs/:id/cancel',
  requireOperator,
  remote((req) => cancel(runId(req))),
)
app.get(
  '/api/releases',
  remote(() => releases()),
)
app.get(
  '/api/deployments',
  remote(() => deployments()),
)
app.get('/api/git/status', async (_req, res, next) => {
  try {
    ok(res, await gitStatus())
  } catch (error) {
    next(error)
  }
})
const reportRoot = resolve(fileURLToPath(new URL('../../../reports/', import.meta.url)))
async function report(name) {
  try {
    return JSON.parse(await readFile(resolve(reportRoot, name), 'utf8'))
  } catch {
    return null
  }
}
app.get('/api/quality/report', async (_req, res, next) => {
  try {
    const [testReport, coverageReport, lintReport, auditReport] = await Promise.all([
      report('vitest.json'),
      report('coverage/coverage-summary.json'),
      report('eslint.json'),
      report('audit.json'),
    ])
    ok(
      res,
      evaluateQuality(
        { testReport, coverageReport, lintReport, auditReport },
        { minimumCoverage: Number(process.env.MIN_COVERAGE || 80) },
      ),
    )
  } catch (error) {
    next(error)
  }
})
app.get('/api/tasks', async (req, res, next) => {
  try {
    let tasks = await listTasks()
    if (req.query.search)
      tasks = tasks.filter((task) =>
        task.title.toLowerCase().includes(String(req.query.search).toLowerCase()),
      )
    if (req.query.status === 'active') tasks = tasks.filter((task) => !task.completed)
    if (req.query.status === 'completed') tasks = tasks.filter((task) => task.completed)
    if (req.query.priority) tasks = tasks.filter((task) => task.priority === req.query.priority)
    ok(res, tasks)
  } catch (error) {
    next(error)
  }
})
app.post('/api/tasks', async (req, res, next) => {
  try {
    const { errors, value } = validateTask(req.body || {})
    if (Object.keys(errors).length) return fail(res, 'Invalid task.', 422, errors)
    const task = { id: randomUUID(), ...value, createdAt: new Date().toISOString() }
    await updateTasks((tasks) => tasks.push(task))
    ok(res, task, 201)
  } catch (error) {
    next(error)
  }
})
app.patch('/api/tasks/:id', async (req, res, next) => {
  try {
    const tasks = await listTasks()
    const current = tasks.find((task) => task.id === req.params.id)
    if (!current) return fail(res, 'Task not found.', 404)
    const { errors, value } = validateTask(req.body || {}, current)
    if (Object.keys(errors).length) return fail(res, 'Invalid task.', 422, errors)
    const task = await updateTasks((items) => {
      const index = items.findIndex((item) => item.id === req.params.id)
      if (index < 0) return null
      items[index] = { ...items[index], ...value }
      return items[index]
    })
    if (!task) return fail(res, 'Task not found.', 404)
    ok(res, task)
  } catch (error) {
    next(error)
  }
})
app.delete('/api/tasks/:id', async (req, res, next) => {
  try {
    const removed = await updateTasks((tasks) => {
      const index = tasks.findIndex((task) => task.id === req.params.id)
      return index < 0 ? false : Boolean(tasks.splice(index, 1).length)
    })
    if (!removed) return fail(res, 'Task not found.', 404)
    res.status(204).end()
  } catch (error) {
    next(error)
  }
})
app.use((error, _req, res, _next) => {
  if (error instanceof SyntaxError && 'body' in error) return fail(res, 'Malformed JSON.', 400)
  if (error.status === 400) return fail(res, error.message, 400)
  if (error.status === 401 || error.status === 403)
    return fail(res, 'GitHub authorization failed. Check token permissions.', error.status)
  if (error.status === 404) return fail(res, 'GitHub resource not found.', 404)
  if (error.status === 409) return fail(res, error.message, 409)
  if (error.status === 422) return fail(res, 'GitHub rejected the workflow inputs or branch.', 422)
  if (error.status === 429) return fail(res, 'GitHub rate limit reached.', 429)
  console.error('API error:', { status: error.status || 500, name: error.name })
  fail(res, 'Internal server error.', 500)
})
