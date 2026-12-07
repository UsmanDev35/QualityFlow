import { describe, expect, it } from 'vitest'
import { operatorHeaders } from './operator-key.js'

describe('operator key request header', () => {
  it('encodes Unicode as an ASCII-safe header without losing the key', () => {
    const key = 'local-operator-key-🔐’'
    const headers = new Headers(operatorHeaders(key))
    expect(decodeURIComponent(headers.get('x-qualityflow-operator-key-encoded'))).toBe(key)
    expect(headers.get('x-qualityflow-operator-key-encoded')).toMatch(/^[\x20-\x7e]+$/)
  })
})
