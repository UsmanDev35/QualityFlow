// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

beforeEach(() => {
  globalThis.fetch = vi.fn(async (_url, options) => {
    if (options?.method === 'POST') return { ok: true, json: async () => ({ data: { id: '1' } }) }
    return { ok: true, json: async () => ({ data: [] }) }
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe('Task Manager', () => {
  it('renders an empty state from an actual API response', async () => {
    render(<App />)
    expect(await screen.findByText(/No tasks match your filters/)).toBeTruthy()
  })
  it('submits a task with the entered title', async () => {
    render(<App />)
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText(/Review CI pipeline/), 'Review tests')
    await user.click(screen.getByRole('button', { name: 'Create task' }))
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/tasks',
        expect.objectContaining({ method: 'POST', body: expect.stringContaining('Review tests') }),
      ),
    )
  })
  it('blocks whitespace-only titles with a clear message before calling the API', async () => {
    render(<App />)
    const user = userEvent.setup()
    await user.type(screen.getByPlaceholderText(/Review CI pipeline/), '    ')
    await user.click(screen.getByRole('button', { name: 'Create task' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Title must contain 3 to 100 characters after trimming whitespace.',
    )
    expect(globalThis.fetch).not.toHaveBeenCalledWith(
      '/api/tasks',
      expect.objectContaining({ method: 'POST' }),
    )

    await user.type(screen.getByPlaceholderText(/Review CI pipeline/), 'Task')
    expect(screen.queryByRole('alert')).toBeNull()
  })
  it('labels the Pages build as a static preview and does not request or create tasks', async () => {
    vi.stubEnv('VITE_PAGES_DEMO', 'true')
    render(<App />)
    expect(screen.getByText('Static GitHub Pages preview')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Create task' }).disabled).toBe(true)
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })
})
