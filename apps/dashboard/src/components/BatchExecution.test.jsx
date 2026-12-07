// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import BatchExecution from './BatchExecution.jsx'

vi.mock('./RunDetails.jsx', () => ({ default: ({ runId }) => <div>Jobs and artifacts for run {runId}</div> }))
afterEach(cleanup)

describe('batch execution display', () => {
  it('counts terminal workflows separately from successful workflows', async () => {
    const user = userEvent.setup()
    render(
      <BatchExecution
        connected
        batch={{
          id: 'batch',
          branch: 'main',
          sha: 'a'.repeat(40),
          startedAt: '2026-12-06T20:00:00Z',
          finished: false,
          items: [
            {
              file: 'ci.yml',
              name: 'CI',
              state: 'completed',
              conclusion: 'success',
              runId: 10,
              url: 'https://example.test/10',
            },
            {
              file: 'matrix.yml',
              name: 'Matrix',
              state: 'completed',
              conclusion: 'failure',
              runId: 11,
              url: 'https://example.test/11',
            },
            {
              file: 'database.yml',
              name: 'Database',
              state: 'in_progress',
              runId: 12,
              url: 'https://example.test/12',
            },
            { file: 'release.yml', name: 'Release', state: 'accepted' },
          ],
        }}
      />,
    )
    expect(
      screen.getByRole('progressbar', { name: 'Workflow completion' }).getAttribute('aria-valuenow'),
    ).toBe('50')
    expect(screen.getByText(/1 successful · 1 failed · 1 running · 1 queued/)).toBeTruthy()
    expect(screen.getByText('Awaiting execution')).toBeTruthy()
    expect(screen.getAllByText('Jobs: expand to inspect').length).toBe(3)
    await user.click(screen.getAllByRole('button', { name: 'Expand' })[0])
    expect(screen.getByText('Jobs and artifacts for run 10')).toBeTruthy()
  })
})
