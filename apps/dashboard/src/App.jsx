import { Fragment, useEffect, useState } from 'react'
import './App.css'
import PipelineBuilder from './components/PipelineBuilder.jsx'
import RunDetails from './components/RunDetails.jsx'

async function read(path) {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return (await response.json()).data
}

function messageOf(error) {
  return error instanceof Error ? error.message : 'Unexpected API error.'
}

function formatDate(value) {
  if (!value) return 'Not reported'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Not reported'
    : date.toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
}

function CheckTable({ checks }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Check</th>
            <th>Actual</th>
            <th>Threshold</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          {checks.map((check) => (
            <tr key={check.name}>
              <td>{check.name}</td>
              <td>{check.actual === null ? 'Not available' : check.actual}</td>
              <td>{check.name === 'coverage' ? `${check.threshold}%` : check.threshold}</td>
              <td>{check.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('qualityflow-theme')
      if (saved === 'light' || saved === 'dark') return saved
    } catch {
      // Browser storage can be unavailable in private contexts.
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const [health, setHealth] = useState('Checking')
  const [connection, setConnection] = useState(null)
  const [workflows, setWorkflows] = useState([])
  const [runs, setRuns] = useState([])
  const [git, setGit] = useState(null)
  const [quality, setQuality] = useState(null)
  const [releases, setReleases] = useState([])
  const [deployments, setDeployments] = useState([])
  const [issues, setIssues] = useState({})
  const [loading, setLoading] = useState(true)
  const [operatorKey, setOperatorKey] = useState('')
  const [selectedWorkflow, setSelectedWorkflow] = useState('')
  const [selectedRunId, setSelectedRunId] = useState('')
  const [suite, setSuite] = useState('unit')
  const [pendingAction, setPendingAction] = useState(false)
  const [message, setMessage] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
    try {
      localStorage.setItem('qualityflow-theme', theme)
    } catch {
      // The toggle still works when storage is unavailable.
    }
  }, [theme])

  useEffect(() => {
    let active = true
    let refreshing = false

    async function refresh() {
      if (refreshing) return
      refreshing = true
      const nextIssues = {}
      try {
        const [apiResult, connectionResult, gitResult, qualityResult] = await Promise.allSettled([
          read('/api/health'),
          read('/api/github/connection'),
          read('/api/git/status'),
          read('/api/quality/report'),
        ])
        if (!active) return

        if (apiResult.status === 'fulfilled') {
          setHealth(apiResult.value.status === 'ok' ? 'Connected' : 'Unavailable')
        } else {
          setHealth('Unavailable')
          nextIssues.api = messageOf(apiResult.reason)
        }

        const remote = connectionResult.status === 'fulfilled' ? connectionResult.value : null
        setConnection(remote)
        if (connectionResult.status === 'rejected') nextIssues.github = messageOf(connectionResult.reason)

        if (gitResult.status === 'fulfilled') setGit(gitResult.value)
        else nextIssues.git = messageOf(gitResult.reason)

        if (qualityResult.status === 'fulfilled') setQuality(qualityResult.value)
        else nextIssues.quality = messageOf(qualityResult.reason)

        if (remote?.connected) {
          const [workflowResult, runResult, releaseResult, deploymentResult] = await Promise.allSettled([
            read('/api/workflows'),
            read('/api/runs'),
            read('/api/releases'),
            read('/api/deployments'),
          ])
          if (!active) return

          if (workflowResult.status === 'fulfilled') setWorkflows(workflowResult.value)
          else nextIssues.workflows = messageOf(workflowResult.reason)
          if (runResult.status === 'fulfilled') setRuns(runResult.value)
          else nextIssues.runs = messageOf(runResult.reason)
          if (releaseResult.status === 'fulfilled') setReleases(releaseResult.value)
          else nextIssues.releases = messageOf(releaseResult.reason)
          if (deploymentResult.status === 'fulfilled') setDeployments(deploymentResult.value)
          else nextIssues.deployments = messageOf(deploymentResult.reason)
        } else {
          setWorkflows([])
          setRuns([])
          setReleases([])
          setDeployments([])
        }

        setIssues(nextIssues)
      } finally {
        refreshing = false
        if (active) setLoading(false)
      }
    }

    refresh()
    const timer = setInterval(refresh, 30000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [refreshKey])

  const githubLabel = connection?.connected
    ? connection.repository
    : issues.github
      ? 'Connection error'
      : connection?.configured
        ? 'Connection error'
        : connection
          ? 'Not configured'
          : 'Unavailable'
  const qualityHasMissingReports = quality?.checks?.some(
    (check) => check.reason === 'Required report missing or malformed.',
  )
  const securityCheck = quality?.checks?.find((check) => check.name === 'security')

  async function submitMutation(path, options, successMessage) {
    setPendingAction(true)
    setMessage(null)
    try {
      const response = await fetch(path, options)
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error?.message || 'GitHub rejected the request.')
      setMessage({ type: 'success', text: successMessage })
      setOperatorKey('')
      setRefreshKey((value) => value + 1)
    } catch (error) {
      setMessage({ type: 'error', text: messageOf(error) })
    } finally {
      setPendingAction(false)
    }
  }

  function dispatch(event) {
    event.preventDefault()
    const workflow = workflows.find((item) => String(item.id) === selectedWorkflow)
    if (!workflow || operatorKey.length < 16) return
    const inputs = workflow.path.endsWith('/reusable-test.yml') ? { suite } : {}
    submitMutation(
      `/api/workflows/${workflow.id}/dispatch`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-qualityflow-operator-key': operatorKey,
        },
        body: JSON.stringify({ inputs }),
      },
      'GitHub accepted the dispatch. Check workflow runs for its execution result.',
    )
  }

  function runAction(run, action) {
    const cancellable = ['queued', 'in_progress', 'requested', 'waiting', 'pending'].includes(run.status)
    if (
      operatorKey.length < 16 ||
      (action === 'rerun' && run.status !== 'completed') ||
      (action === 'cancel' && !cancellable)
    )
      return
    submitMutation(
      `/api/runs/${run.id}/${action}`,
      {
        method: 'POST',
        headers: { 'x-qualityflow-operator-key': operatorKey },
      },
      `GitHub accepted ${action} for run ${run.id}. Check its status for the execution result.`,
    )
  }

  return (
    <div className="shell">
      <aside>
        <div className="logo">
          ◆ <span>QualityFlow</span>
        </div>
        <nav aria-label="Main navigation">
          <a className="selected" href="#overview">
            Overview
          </a>
          <a href="#workflows">CI/CD Pipelines</a>
          <a href="#builder">Pipeline Builder</a>
          <a href="#workflows">Execution Machines</a>
          <a href="#quality">Testing &amp; Quality Gates</a>
          <a href="#security">Security Center</a>
          <a href="#integrations">Git &amp; GitHub</a>
          <a href="#deployments">Deployments &amp; Artifacts</a>
          <a href="http://127.0.0.1:5174">Task Manager ↗</a>
        </nav>
        <div className="aside-foot">
          SQE classroom project
          <br />
          Live data where connected
        </div>
      </aside>
      <main>
        <div className="topbar">
          <span>QualityFlow / Overview</span>
          <div className="topbar-actions">
            <span>Local development</span>
            <button
              className="theme-toggle"
              type="button"
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              aria-pressed={theme === 'dark'}
              onClick={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
            >
              {theme === 'light' ? '☾ Dark mode' : '☀ Light mode'}
            </button>
          </div>
        </div>
        <div className="content" id="overview">
          <div className="heading">
            <div>
              <p className="eyebrow">SOFTWARE QUALITY ENGINEERING</p>
              <h1>Project overview</h1>
              <p>Live repository, workflow, quality and deployment data from the configured services.</p>
            </div>
            <a className="primary" href="http://127.0.0.1:5174">
              Open Task Manager ↗
            </a>
          </div>
          {loading && (
            <p className="muted" role="status">
              Loading dashboard data…
            </p>
          )}
          {issues.api && (
            <p className="error" role="alert">
              Backend API: {issues.api}
            </p>
          )}
          {message && (
            <p
              className={message.type === 'error' ? 'error' : 'notice'}
              role={message.type === 'error' ? 'alert' : 'status'}
            >
              {message.text}
            </p>
          )}
          <div className="cards">
            <article>
              <small>Backend API</small>
              <strong>{health}</strong>
              <p>Health endpoint at 127.0.0.1:5000</p>
            </article>
            <article>
              <small>GitHub repository</small>
              <strong>{githubLabel}</strong>
              <p>
                {connection?.connected
                  ? 'Live repository data is available.'
                  : 'Workflow data requires a backend GitHub connection.'}
              </p>
            </article>
            <article>
              <small>Local Git branch</small>
              <strong>{git?.branch || (issues.git ? 'Unavailable' : 'Checking')}</strong>
              <p>
                {git ? `${git.changedFiles.length} changed files` : 'Repository status is not available.'}
              </p>
            </article>
          </div>

          <section className="panel" id="workflows">
            <div className="section-head">
              <div>
                <h2>CI/CD pipelines</h2>
                <p>Workflow runs and execution results returned by GitHub.</p>
              </div>
              {connection?.connected && (
                <a
                  href={`https://github.com/${connection.repository}/actions`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open Actions ↗
                </a>
              )}
            </div>
            {connection?.connected ? (
              <>
                {issues.runs && (
                  <p role="alert" className="error">
                    Workflow runs: {issues.runs}
                  </p>
                )}
                {loading && runs.length === 0 ? (
                  <p className="muted">Loading workflow runs…</p>
                ) : runs.length > 0 ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Workflow run</th>
                          <th>Status</th>
                          <th>Conclusion</th>
                          <th>Branch</th>
                          <th>Started</th>
                          <th>Inspect</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {runs.map((run) => {
                          const cancellable = [
                            'queued',
                            'in_progress',
                            'requested',
                            'waiting',
                            'pending',
                          ].includes(run.status)
                          const actionable = run.status === 'completed' || cancellable
                          const action = run.status === 'completed' ? 'rerun' : 'cancel'
                          const expanded = selectedRunId === String(run.id)
                          return (
                            <Fragment key={run.id}>
                              <tr className={expanded ? 'run-selected' : undefined}>
                                <td>
                                  <a href={run.url} target="_blank" rel="noreferrer">
                                    {run.name || `Run ${run.id}`}
                                  </a>
                                  <small className="subtext">{run.sha?.slice(0, 8)}</small>
                                </td>
                                <td>{run.status}</td>
                                <td>{run.conclusion || 'In progress'}</td>
                                <td>{run.branch || 'Not reported'}</td>
                                <td>{formatDate(run.createdAt)}</td>
                                <td>
                                  <button
                                    type="button"
                                    className="secondary-button"
                                    aria-label={`${expanded ? 'Hide' : 'View'} details for ${run.name}`}
                                    aria-expanded={expanded}
                                    aria-controls={`run-details-${run.id}`}
                                    onClick={() =>
                                      setSelectedRunId((selected) =>
                                        selected === String(run.id) ? '' : String(run.id),
                                      )
                                    }
                                  >
                                    {expanded ? 'Hide details' : 'View details'}
                                  </button>
                                </td>
                                <td>
                                  {actionable ? (
                                    <button
                                      type="button"
                                      aria-label={`${action === 'rerun' ? 'Rerun' : 'Cancel'} ${run.name}`}
                                      disabled={operatorKey.length < 16 || pendingAction}
                                      onClick={() => runAction(run, action)}
                                    >
                                      {pendingAction ? 'Working…' : action === 'rerun' ? 'Rerun' : 'Cancel'}
                                    </button>
                                  ) : (
                                    <span className="muted">Unavailable</span>
                                  )}
                                </td>
                              </tr>
                              {expanded && (
                                <tr className="run-detail-row">
                                  <td colSpan={7}>
                                    <RunDetails
                                      runId={String(run.id)}
                                      connected={Boolean(connection?.connected)}
                                      refreshKey={refreshKey}
                                    />
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : !issues.runs ? (
                  <p className="muted">GitHub returned no workflow runs.</p>
                ) : null}
                <p className="muted">
                  {workflows.length} active workflow definitions loaded. Refreshes every 30 seconds.
                </p>
                {issues.workflows && (
                  <p role="alert" className="error">
                    Workflow definitions: {issues.workflows}
                  </p>
                )}
                <label className="operator-key">
                  Local operator key
                  <input
                    type="password"
                    minLength={16}
                    value={operatorKey}
                    onChange={(event) => setOperatorKey(event.target.value)}
                    autoComplete="off"
                    aria-describedby="operator-key-help"
                  />
                </label>
                <p className="muted" id="operator-key-help">
                  Required for dispatch, rerun and cancellation. The key is sent to the API for each request
                  and is not saved.
                </p>
                {workflows.length > 0 && (
                  <form onSubmit={dispatch} className="dispatch-form">
                    <label>
                      Manual workflow
                      <select
                        required
                        value={selectedWorkflow}
                        onChange={(event) => setSelectedWorkflow(event.target.value)}
                      >
                        <option value="">Select a workflow</option>
                        {workflows
                          .filter((workflow) => workflow.state === 'active')
                          .map((workflow) => (
                            <option value={workflow.id} key={workflow.id}>
                              {workflow.name}
                            </option>
                          ))}
                      </select>
                    </label>
                    {workflows
                      .find((item) => String(item.id) === selectedWorkflow)
                      ?.path.endsWith('/reusable-test.yml') && (
                      <label>
                        Suite
                        <select value={suite} onChange={(event) => setSuite(event.target.value)}>
                          <option value="unit">Unit</option>
                          <option value="integration">Integration</option>
                          <option value="component">Component</option>
                          <option value="coverage">Coverage</option>
                        </select>
                      </label>
                    )}
                    <button type="submit" disabled={operatorKey.length < 16 || pendingAction}>
                      {pendingAction ? 'Dispatching…' : 'Dispatch selected workflow'}
                    </button>
                  </form>
                )}
              </>
            ) : loading ? (
              <p className="muted">Checking GitHub connection…</p>
            ) : issues.github ? (
              <p role="alert" className="error">
                GitHub connection failed: {issues.github}
              </p>
            ) : (
              <p className="muted">
                GitHub is not configured. Add server-side repository settings to view live workflows.
              </p>
            )}
          </section>

          <section className="panel" id="quality">
            <h2>Testing and quality gates</h2>
            <p>Results are calculated from available local test, coverage, lint and audit reports.</p>
            {issues.quality && (
              <p role="alert" className="error">
                Quality report unavailable: {issues.quality}
              </p>
            )}
            {!quality ? (
              <p className="muted">
                {loading ? 'Loading quality report…' : 'No quality report was returned.'}
              </p>
            ) : (
              <>
                <p
                  className={
                    qualityHasMissingReports ? 'muted' : quality.status === 'passed' ? 'notice' : 'error'
                  }
                >
                  Quality gate: {qualityHasMissingReports ? 'Reports unavailable' : quality.status}
                  {qualityHasMissingReports && ' (missing or malformed reports fail the gate).'}
                </p>
                <CheckTable checks={quality.checks || []} />
              </>
            )}
          </section>

          <section className="panel" id="security">
            <h2>Security center</h2>
            <p>Dependency security status from the quality report; no synthetic counts are shown.</p>
            {!securityCheck || securityCheck.actual === null ? (
              <p className="muted">No usable dependency audit report is available.</p>
            ) : (
              <p className={securityCheck.status === 'passed' ? 'notice' : 'error'}>
                High and critical dependency vulnerabilities: {securityCheck.actual} (limit{' '}
                {securityCheck.threshold})
              </p>
            )}
          </section>

          <PipelineBuilder />

          <section className="panel" id="integrations">
            <h2>Git and GitHub</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Source</th>
                    <th>Observed status</th>
                    <th>Details</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Local Git</td>
                    <td>{git?.branch || 'Unavailable'}</td>
                    <td>
                      {git
                        ? `${git.changedFiles.length} changed files`
                        : issues.git || 'Waiting for repository status.'}
                    </td>
                  </tr>
                  <tr>
                    <td>GitHub repository</td>
                    <td>{githubLabel}</td>
                    <td>
                      {connection?.connected
                        ? `Default branch: ${connection.defaultBranch}`
                        : 'Connection is server-configured.'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel" id="deployments">
            <h2>Deployments and releases</h2>
            <p>GitHub deployment and release records are shown only when the repository returns them.</p>
            {!connection?.connected ? (
              <p className="muted">Connect GitHub to view deployment and release records.</p>
            ) : (
              <>
                {issues.deployments && (
                  <p role="alert" className="error">
                    Deployments: {issues.deployments}
                  </p>
                )}
                {issues.releases && (
                  <p role="alert" className="error">
                    Releases: {issues.releases}
                  </p>
                )}
                <h3>Deployments</h3>
                {deployments.length ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Environment</th>
                          <th>Ref</th>
                          <th>Commit</th>
                          <th>Created</th>
                        </tr>
                      </thead>
                      <tbody>
                        {deployments.map((deployment) => (
                          <tr key={deployment.id}>
                            <td>{deployment.environment}</td>
                            <td>{deployment.ref}</td>
                            <td>{deployment.sha?.slice(0, 8) || 'Not reported'}</td>
                            <td>{formatDate(deployment.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : !issues.deployments ? (
                  <p className="muted">GitHub returned no deployments.</p>
                ) : null}
                <h3>Releases</h3>
                {releases.length ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Release</th>
                          <th>Tag</th>
                          <th>State</th>
                          <th>Published</th>
                        </tr>
                      </thead>
                      <tbody>
                        {releases.map((release) => (
                          <tr key={release.id}>
                            <td>
                              <a href={release.url} target="_blank" rel="noreferrer">
                                {release.name || release.tag}
                              </a>
                            </td>
                            <td>{release.tag}</td>
                            <td>
                              {release.draft ? 'Draft' : release.prerelease ? 'Pre-release' : 'Published'}
                            </td>
                            <td>{formatDate(release.publishedAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : !issues.releases ? (
                  <p className="muted">GitHub returned no releases.</p>
                ) : null}
              </>
            )}
          </section>

          <section className="panel" id="lifecycle">
            <div className="section-head">
              <div>
                <h2>Pipeline lifecycle</h2>
                <p>Educational process map; execution results are displayed above from live sources.</p>
              </div>
              <span className="pill">Teaching diagram</span>
            </div>
            <div className="steps">
              {[
                'Code change',
                'Local validation',
                'Git commit',
                'GitHub Actions',
                'Quality gate',
                'Deployment',
              ].map((step, index) => (
                <div className="step" key={step}>
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <strong>{step}</strong>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  )
}
