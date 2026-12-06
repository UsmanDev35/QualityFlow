import { describe, expect, it } from 'vitest'
import { validateTask } from '../src/validators/task.js'

describe('task validation', () => {
  it('normalizes a valid task', () => {
    const result = validateTask({ title: '  Review CI  ', priority: 'high', dueDate: '2026-12-10' })
    expect(result.errors).toEqual({})
    expect(result.value.title).toBe('Review CI')
  })
  it('accepts boundary titles and rejects out-of-range values', () => {
    for (const title of ['abc', 'a'.repeat(100)]) expect(validateTask({ title }).errors).toEqual({})
    for (const title of ['', '   ', '\t\n', 'ab', 'a'.repeat(101), 123])
      expect(validateTask({ title }).errors.title).toBeTruthy()
    expect(validateTask({ title: 'Valid', priority: 'urgent' }).errors.priority).toBeTruthy()
    expect(validateTask({ title: 'Valid', dueDate: '2026-02-30' }).errors.dueDate).toBeTruthy()
    expect(validateTask({ title: 'Valid', dueDate: 'tomorrow' }).errors.dueDate).toBeTruthy()
    expect(validateTask({ title: 'Valid', completed: 'yes' }).errors.completed).toBeTruthy()
  })
  it('retains existing fields on a partial update', () => {
    const result = validateTask(
      { completed: true },
      { title: 'Valid', priority: 'low', dueDate: null, completed: false },
    )
    expect(result.errors).toEqual({})
    expect(result.value.completed).toBe(true)
    expect(result.value.title).toBe('Valid')
  })
})
