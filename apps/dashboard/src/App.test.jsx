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
    workflowId: 7,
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
    workflowId: 8,
    sha: '1234567890abcdef',
    createdAt: '2026-12-05T07:30:00Z',
    url: 'https://github.com/UsmanDev35/QualityFlow/actions/runs/111',
  },
  {
    id: 112,
    workflowId: 7,
    name: 'QualityFlow CI',
    status: 'completed',
    conclusion: 'success',
    branch: 'main',
    sha: '1234567890abcdef',
    createdAt: '2026-12-05T07:20:00Z',
    url: 'https://github.com/UsmanDev35/QualityFlow/actions/runs/112',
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
  let batchDispatched = false
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path, options = {}) => {
      if (options.method === 'POST' && path === '/api/quality-checks/run-all') {
        batchDispatched = true
        return response({
          id: 'batch-1',
          branch: 'main',
          sha: '1234567890abcdef',
          finished: true,
          items: [
            {
              file: 'ci.yml',
              name: 'QualityFlow CI',
              state: 'dispatch_error',
              error: 'GitHub rejected dispatch',
            },
          ],
        })
      }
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
          { id: 7, name: 'QualityFlow CI', path: '.github/workflows/reusable-test.yml', state: 'active' },
          { id: 8, name: 'Running CI', path: '.github/workflows/matrix.yml', state: 'active' },
          { id: 9, name: 'Scheduled audit', path: '.github/workflows/audit.yml', state: 'active' },
        ],
        '/api/workflow-readiness': {
          azure: 'Configuration required',
          selfHosted: 'Runner required',
          dependabot: 'GitHub managed workflow',
          attestation: 'Enable attestations first',
        },
        '/api/branches?page=1': {
          items: [
            { name: 'main', sha: '1234567890abcdef' },
            { name: 'feature/pipeline-filters', sha: 'abcdef1234567890' },
          ],
          defaultBranch: 'main',
          page: 1,
          hasNext: false,
        },
        '/api/commits?branch=main&page=1': {
          items: [{ sha: '1234567890abcdef', shortSha: '1234567', message: 'Initial quality pipeline' }],
          page: 1,
          hasNext: false,
        },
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
      if (String(path).startsWith('/api/commits?branch=feature%2Fpipeline-filters')) {
        return response({
          items: [{ sha: 'abcdef1234567890', shortSha: 'abcdef1', message: 'Pipeline filters' }],
          page: 1,
          hasNext: false,
        })
      }
      if (String(path).startsWith('/api/runs?')) {
        const query = new URL(path, 'http://localhost').searchParams
        const updatedRuns = batchDispatched
          ? [
              {
                ...runs[0],
                id: 210,
                createdAt: '2026-12-06T20:48:17Z',
                url: 'https://github.com/UsmanDev35/QualityFlow/actions/runs/210',
              },
              ...runs,
            ]
          : runs
        const matching = updatedRuns.filter(
          (run) =>
            (!query.has('head_sha') || run.sha === query.get('head_sha')) &&
            (!query.has('workflow_id') || String(run.workflowId) === query.get('workflow_id')) &&
            (!query.has('status') || query.get('status') === 'all' || run.status === query.get('status')),
        )
        return response({
          items: matching,
          totalCount: matching.length,
          page: Number(query.get('page') || 1),
          hasNext: false,
        })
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
  it('submits the selected branch and commit once and shows a real dispatch error', async () => {
    const user = userEvent.setup()
    render(<App />)
    const button = await screen.findByRole('button', { name: 'Run All Quality Checks' })
    await screen.findByLabelText('Filter commit')
    await user.type(screen.getByLabelText('Local operator key'), 'local-operator-key-123')
    await waitFor(() => expect(button.disabled).toBe(false))
    await user.click(button)
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(
        '/api/quality-checks/run-all',
        expect.objectContaining({ body: JSON.stringify({ branch: 'main', sha: '1234567890abcdef' }) }),
      ),
    )
    expect(await screen.findByText('GitHub rejected dispatch')).toBeTruthy()
    expect(screen.getByText(/Azure OIDC: Configuration required/)).toBeTruthy()
    await waitFor(() =>
      expect(document.querySelector('.workflow-table tbody tr').textContent).toMatch(/Dec (6|7), 2026/),
    )
    expect(document.querySelector('.workflow-table tbody tr').textContent).not.toMatch(/Dec 5, 2026/)
  })
  it('loads live workflow, job, step, runner and artifact data through the API', async () => {
    const user = userEvent.setup()
    render(<App />)

    expect((await screen.findAllByText('UsmanDev35/QualityFlow')).length).toBeGreaterThan(0)
    const viewButton = (await screen.findAllByRole('button', { name: 'View details' }))[0]
    const runRow = viewButton.closest('tr')
    await user.click(viewButton)

    const detailRow = runRow.nextElementSibling
    expect(detailRow.classList.contains('run-detail-row')).toBe(true)
    expect(detailRow.querySelector('td').colSpan).toBe(6)
    expect(runRow.textContent).toMatch(/Dec 5, 2026/)
    expect(runRow.textContent).toMatch(/AM|PM/)

    expect(await screen.findByText('GitHub Actions 14')).toBeTruthy()
    await user.click(screen.getByText('2/2 steps · 100%'))
    expect(screen.getByText('Run production build')).toBeTruthy()
    expect(screen.getByText('2,048 bytes')).toBeTruthy()
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/runs/110')
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/runs/110/jobs')
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/runs/110/artifacts')
    await user.click(screen.getByRole('button', { name: 'Hide details' }))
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

  it('shows each workflow once, marks unmatched workflows and filters execution history', async () => {
    const user = userEvent.setup()
    render(<App />)

    await screen.findByText('Not triggered')
    expect(
      document.querySelectorAll('.workflow-table tbody > tr:not(.run-detail-row):not(.history-row)'),
    ).toHaveLength(3)
    expect(document.querySelectorAll('.workflow-table tbody a').length).toBe(3)
    expect(screen.getByText('Not triggered')).toBeTruthy()
    expect(screen.getByLabelText('Filter branch').value).toBe('main')
    expect(screen.getByLabelText('Filter commit').value).toBe('1234567890abcdef')

    await user.selectOptions(screen.getByLabelText('Filter branch'), 'feature/pipeline-filters')
    await waitFor(() => expect(screen.getByLabelText('Filter commit').value).toBe('abcdef1234567890'))
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining('head_sha=abcdef1234567890')),
    )
    await user.selectOptions(screen.getByLabelText('Filter branch'), 'main')
    await waitFor(() => expect(screen.getByLabelText('Filter commit').value).toBe('1234567890abcdef'))

    await user.selectOptions(screen.getByLabelText('Filter workflow status'), 'completed')
    await waitFor(() =>
      expect(globalThis.fetch).toHaveBeenCalledWith(expect.stringContaining('status=completed')),
    )

    await user.click(screen.getAllByRole('button', { name: 'History' })[0])
    expect(await screen.findByText('Previous executions')).toBeTruthy()
    expect(await screen.findByText(/completed.*success/)).toBeTruthy()
  }, 15000)

  it('sends allowlisted dispatch inputs and operator-authorized run actions', async () => {
    const user = userEvent.setup()
    render(<App />)
    await screen.findByLabelText('Manual workflow')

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
          headers: expect.objectContaining({ 'x-qualityflow-operator-key-encoded': encodeURIComponent(key) }),
          body: JSON.stringify({ inputs: { suite: 'coverage' }, branch: 'main', sha: '1234567890abcdef' }),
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
          headers: { 'x-qualityflow-operator-key-encoded': encodeURIComponent(key) },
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
          headers: { 'x-qualityflow-operator-key-encoded': encodeURIComponent(key) },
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
