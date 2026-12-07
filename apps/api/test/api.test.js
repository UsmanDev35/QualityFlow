import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'

let directory
let app
beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'qualityflow-test-'))
  process.env.QUALITYFLOW_DATA_FILE = join(directory, 'tasks.json')
  ;({ app } = await import('../src/app.js'))
})
afterAll(async () => {
  await rm(directory, { recursive: true, force: true })
})

async function call(path, method = 'GET', body) {
  const agent = request(app)[method.toLowerCase()](path)
  const response = body ? await agent.send(body) : await agent
  return { status: response.status, json: response.status === 204 ? null : response.body }
}

describe('Task API', () => {
  it('accepts a Unicode operator key through the encoded header', async () => {
    const previous = process.env.QUALITYFLOW_OPERATOR_KEY
    const key = 'local-operator-key-🔐’'
    process.env.QUALITYFLOW_OPERATOR_KEY = key
    try {
      const accepted = await request(app)
        .post('/api/quality-checks/run-all')
        .set('x-qualityflow-operator-key-encoded', encodeURIComponent(key))
        .send({})
      expect(accepted.status).toBe(503) // Authorization passed; GitHub is not configured in this test.
      const rejected = await request(app)
        .post('/api/quality-checks/run-all')
        .set('x-qualityflow-operator-key-encoded', encodeURIComponent('wrong-key'))
        .send({})
      expect(rejected.status).toBe(403)
    } finally {
      if (previous === undefined) delete process.env.QUALITYFLOW_OPERATOR_KEY
      else process.env.QUALITYFLOW_OPERATOR_KEY = previous
    }
  })
  it('checks health, validation and persistent CRUD', async () => {
    expect((await call('/api/health')).status).toBe(200)
    expect((await call('/api/tasks')).json.data).toEqual([])
    for (const title of ['   ', '\t\n', 'ab', 'a'.repeat(101)]) {
      const invalid = await call('/api/tasks', 'POST', { title })
      expect(invalid.status).toBe(422)
      expect(invalid.json.error.details.title).toBeTruthy()
    }
    const created = await call('/api/tasks', 'POST', { title: 'Review pipeline', priority: 'high' })
    expect(created.status).toBe(201)
    const id = created.json.data.id
    expect((await call('/api/tasks')).json.data[0].id).toBe(id)
    expect((await call(`/api/tasks/${id}`, 'PATCH', { completed: true })).json.data.completed).toBe(true)
    expect((await call('/api/tasks?status=completed')).json.data).toHaveLength(1)
    expect((await call('/api/tasks?search=missing')).json.data).toHaveLength(0)
    expect((await call(`/api/tasks/${id}`, 'DELETE')).status).toBe(204)
    expect((await call('/api/tasks')).json.data).toEqual([])
    expect((await call(`/api/tasks/${id}`, 'PATCH', { title: 'No longer there' })).status).toBe(404)
  })
  it('rejects malformed JSON', async () => {
    const response = await request(app).post('/api/tasks').set('Content-Type', 'application/json').send('{')
    expect(response.status).toBe(400)
    expect(response.body.error.message).toBe('Malformed JSON.')
  })
})
