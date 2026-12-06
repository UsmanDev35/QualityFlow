// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App.jsx'

vi.mock('./components/PipelineBuilder.jsx', () => ({ default: () => null }))

const runs = [
  {
    id: 110,
    name: 'QualityFlow CI',
    status: 'completed',
    conclusion: 'success',
    branch: 'main',
    sha: '1234567890abcdef',
    createdAt: '2026-12-05T07:26:42Z',
    url: 'https://github.com/UsmanDev35/QualityFlow/actions/runs/110',
  },
  {
    id: 111,
    name: 'Running CI',
    status: 'in_progress',
    conclusion: null,
    branch: 'main',
    sha: 'abcdef1234567890',
    createdAt: '2026-12-05T07:30:00Z',
    url: 'https://github.com/UsmanDev35/QualityFlow/actions/runs/111',
  },
]

const qualityReport = {
  status: 'passed',
  checks: [
    { name: 'tests', actual: 0, threshold: 0, status: 'passed', reason: 'Threshold satisfied.' },
    { name: 'coverage', actual: 80, threshold: 80, status: 'passed', reason: 'Threshold satisfied.' },
    { name: 'lint', actual: 0, threshold: 0, status: 'passed', reason: 'Threshold satisfied.' },
    { name: 'security', actual: 0, threshold: 0, status: 'passed', reason: 'Threshold satisfied.' },
  ],
}

function response(data, ok = true) {
  return { ok, json: async () => ({ data }) }
}

function installConnectedApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path, options = {}) => {
      if (options.method === 'POST') return response({ accepted: true }, true)
      const routes = {
        '/api/health': { status: 'ok' },
        '/api/github/connection': {
          configured: true,
          connected: true,
          repository: 'UsmanDev35/QualityFlow',
          defaultBranch: 'main',
        },
        '/api/git/status': { branch: 'main', changedFiles: [] },
        '/api/quality/report': qualityReport,
        '/api/workflows': [
          { id: 7, name: 'Reusable tests', path: '.github/workflows/reusable-test.yml', state: 'active' },
        ],
        '/api/runs': runs,
        '/api/releases': [],
        '/api/deployments': [],
        '/api/runs/110': {
          id: 110,
          name: 'QualityFlow CI',
          status: 'completed',
          conclusion: 'success',
          branch: 'main',
          sha: '1234567890abcdef',
          createdAt: '2026-12-05T07:26:42Z',
          updatedAt: '2026-12-05T07:28:02Z',
          url: 'https://github.com/UsmanDev35/QualityFlow/actions/runs/110',
        },
        '/api/runs/110/jobs': [
          {
            id: 9,
            name: 'build',
            status: 'completed',
            conclusion: 'success',
            runnerName: 'GitHub Actions 14',
            runnerGroupName: 'GitHub Actions',
            steps: [
              { number: 1, name: 'Set up job', status: 'completed', conclusion: 'success' },
              { number: 2, name: 'Run production build', status: 'completed', conclusion: 'success' },
            ],
          },
        ],
        '/api/runs/110/artifacts': [
          {
            id: 35,
            name: 'frontend-build',
            sizeBytes: 2048,
            expired: false,
            expiresAt: '2027-01-04T00:00:00Z',
          },
        ],
      }
      return response(routes[path] ?? [])
    }),
  )
}

beforeEach(() => {
  localStorage.removeItem('qualityflow-theme')
  installConnectedApi()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.removeItem('qualityflow-theme')
  delete document.documentElement.dataset.theme
  document.documentElement.style.colorScheme = ''
})

describe('QualityFlow dashboard integration', () => {
  it('loads live workflow, job, step, runner and artifact data through the API', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect((await screen.findAllByText('UsmanDev35/QualityFlow')).length).toBeGreaterThan(0)
    const viewButton = screen.getByRole('button', { name: 'View details for QualityFlow CI' })
    const runRow = viewButton.closest('tr')
    await user.click(viewButton)

    const detailRow = runRow.nextElementSibling
    expect(detailRow.classList.contains('run-detail-row')).toBe(true)
    expect(detailRow.querySelector('td').colSpan).toBe(7)
    expect(runRow.textContent).toMatch(/Dec 5, 2026/)
    expect(runRow.textContent).toMatch(/AM|PM/)

    expect(await screen.findByText('GitHub Actions 14')).toBeTruthy()
    await user.click(screen.getByText('2 steps'))
    expect(screen.getByText('Run production build')).toBeTruthy()
    expect(screen.getByText('2,048 bytes')).toBeTruthy()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/runs/110')
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/runs/110/jobs')
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/runs/110/artifacts')
    await user.click(screen.getByRole('button', { name: 'Hide details for QualityFlow CI' }))
    expect(runRow.nextElementSibling?.classList.contains('run-detail-row')).toBe(false)
  }, 15000)

  it('switches between light and dark palettes and remembers the selection', async () => {
    const user = userEvent.setup()
    render(<App />)
    expect(document.documentElement.dataset.theme).toBe('light')
    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('qualityflow-theme')).toBe('dark')
    cleanup()
    render(<App />)
    expect(document.documentElement.dataset.theme).toBe('dark')
    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(document.documentElement.dataset.theme).toBe('light')
  }, 15000)

  it('sends allowlisted dispatch inputs and operator-authorized run actions', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByText('QualityFlow CI')

    const key = 'local-operator-key-123'
    await user.type(screen.getByLabelText('Local operator key'), key)
    await user.selectOptions(screen.getByLabelText('Manual workflow'), '7')
    await user.selectOptions(screen.getByLabelText('Suite'), 'coverage')
    await user.click(screen.getByRole('button', { name: 'Dispatch selected workflow' }))

    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/workflows/7/dispatch',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({ 'x-qualityflow-operator-key': key }),
          body: JSON.stringify({ inputs: { suite: 'coverage' } }),
        }),
      ),
    )
    expect((await screen.findByRole('status')).textContent).toMatch(/GitHub accepted the dispatch/)

    await user.type(screen.getByLabelText('Local operator key'), key)
    await user.click(screen.getByRole('button', { name: 'Rerun QualityFlow CI' }))
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/runs/110/rerun',
        expect.objectContaining({
          method: 'POST',
          headers: { 'x-qualityflow-operator-key': key },
        }),
      ),
    )

    await user.type(screen.getByLabelText('Local operator key'), key)
    await user.click(screen.getByRole('button', { name: 'Cancel Running CI' }))
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/runs/111/cancel',
        expect.objectContaining({
          method: 'POST',
          headers: { 'x-qualityflow-operator-key': key },
        }),
      ),
    )
  }, 15000)

  it('distinguishes a disconnected GitHub integration and missing quality reports', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (path) => {
        if (path === '/api/github/connection') return response({ configured: false, connected: false })
        if (path === '/api/health') return response({ status: 'ok' })
        if (path === '/api/git/status') return response({ branch: 'main', changedFiles: [] })
        if (path === '/api/quality/report')
          return response({
            status: 'failed',
            checks: [
              {
                name: 'tests',
                actual: null,
                threshold: 0,
                status: 'failed',
                reason: 'Required report missing or malformed.',
              },
              {
                name: 'security',
                actual: null,
                threshold: 0,
                status: 'failed',
                reason: 'Required report missing or malformed.',
              },
            ],
          })
        return response([])
      }),
    )
    render(<App />)

    expect(await screen.findByText(/GitHub is not configured/)).toBeTruthy()
    expect(await screen.findByText(/Quality gate: Reports unavailable/)).toBeTruthy()
    expect(screen.getByText('No usable dependency audit report is available.')).toBeTruthy()
  })
})
