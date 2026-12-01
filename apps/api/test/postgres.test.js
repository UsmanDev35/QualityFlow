import { describe, expect, it } from 'vitest'

describe.skipIf(!process.env.TEST_DATABASE_URL)('PostgreSQL service container', () => {
  it('connects and executes a transaction with a rollback', async () => {
    const { Client } = await import('pg')
    const client = new Client({
      connectionString: process.env.TEST_DATABASE_URL,
      connectionTimeoutMillis: 5000,
    })
    try {
      await client.connect()
      await client.query('BEGIN')
      const result = await client.query('SELECT $1::int + $2::int AS total', [2, 3])
      expect(result.rows[0].total).toBe(5)
      await client.query('ROLLBACK')
    } finally {
      await client.end()
    }
  })
})
