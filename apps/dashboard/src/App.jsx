import { useEffect, useState } from 'react'
import './App.css'
import PipelineBuilder from './components/PipelineBuilder.jsx'

async function read(path) {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return (await response.json()).data
}

export default function App() {
  const [health, setHealth] = useState('Checking')
  const [connection, setConnection] = useState(null)
  const [workflows, setWorkflows] = useState([])
  const [runs, setRuns] = useState([])
  const [git, setGit] = useState(null)
  const [error, setError] = useState('')
  const [operatorKey, setOperatorKey] = useState('')
  const [selectedWorkflow, setSelectedWorkflow] = useState('')
  const [suite, setSuite] = useState('unit')
  useEffect(() => {
    let active = true
    async function refresh() {
      try {
        const [api, remote, local] = await Promise.all([
          read('/api/health'),
          read('/api/github/connection'),
          read('/api/git/status'),
        ])
        if (!active) return
        setHealth(api.status === 'ok' ? 'Connected' : 'Unavailable')
        setConnection(remote)
        setGit(local)
        if (remote.connected) {
          const [actualWorkflows, actualRuns] = await Promise.all([read('/api/workflows'), read('/api/runs')])
          if (active) {
            setWorkflows(actualWorkflows)
            setRuns(actualRuns)
            setError('')
          }
        } else {
          setWorkflows([])
          setRuns([])
          setError('')
        }
      } catch (cause) {
        if (active) {
          setHealth('Unavailable')
          setError(cause.message)
        }
      }
    }
    refresh()
    const timer = setInterval(refresh, 30000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [])
  const github = connection?.connected
    ? connection.repository
    : connection?.configured
      ? 'Connection error'
      : 'Not configured'
  async function dispatch(event) {
    event.preventDefault()
    const workflow = workflows.find((item) => String(item.id) === selectedWorkflow)
    if (!workflow) return
    const inputs = workflow.path.endsWith('/reusable-test.yml') ? { suite } : {}
    try {
      const response = await fetch(`/api/workflows/${workflow.id}/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-qualityflow-operator-key': operatorKey },
        body: JSON.stringify({ inputs }),
      })
      if (!response.ok) throw new Error((await response.json()).error?.message || 'Dispatch failed.')
      setError('GitHub accepted the dispatch. Run history may take a moment to update.')
      setOperatorKey('')
    } catch (cause) {
      setError(cause.message)
    }
  }
  async function runAction(run, action) {
    if (!operatorKey) {
      setError('Enter the local operator key before changing a run.')
      return
    }
    try {
      const response = await fetch(`/api/runs/${run.id}/${action}`, {
        method: 'POST',
        headers: { 'x-qualityflow-operator-key': operatorKey },
      })
      if (!response.ok) throw new Error((await response.json()).error?.message || 'Action failed.')
      setError(`GitHub accepted ${action} for run ${run.id}.`)
      setOperatorKey('')
    } catch (cause) {
      setError(cause.message)
    }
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
          <a href="#workflows">Workflows</a>
          <a href="#builder">Pipeline builder</a>
          <a href="#lifecycle">Pipeline lifecycle</a>
          <a href="#integrations">Integrations</a>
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
          Workspace / Overview <span>Local development</span>
        </div>
        <div className="content" id="overview">
          <div className="heading">
            <div>
              <p className="eyebrow">QUALITY ENGINEERING</p>
              <h1>Project overview</h1>
              <p>Repository status and actual workflow runs from the configured GitHub repository.</p>
            </div>
            <a className="primary" href="http://127.0.0.1:5174">
              Open Task Manager ↗
            </a>
          </div>
          {error && <p role="alert">Connection issue: {error}</p>}
          <div className="cards">
            <article>
              <small>Backend API</small>
              <strong>{health}</strong>
              <p>Health endpoint at localhost:5000</p>
            </article>
            <article>
              <small>GitHub repository</small>
              <strong>{github}</strong>
              <p>Workflow history appears only after connection succeeds.</p>
            </article>
            <article>
              <small>Local Git</small>
              <strong>{git?.branch || 'Unavailable'}</strong>
              <p>{git ? `${git.changedFiles.length} changed files` : 'Awaiting repository status'}</p>
            </article>
          </div>
          <section className="panel" id="workflows">
            <h2>Workflow runs</h2>
            {!connection?.connected ? (
              <p>Configure a backend GitHub token, owner and repository to view real runs.</p>
            ) : runs.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Workflow</th>
                    <th>Status</th>
                    <th>Conclusion</th>
                    <th>Branch</th>
                    <th>Started</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run) => (
                    <tr key={run.id}>
                      <td>
                        <a href={run.url} target="_blank" rel="noreferrer">
                          {run.name || `Run ${run.id}`}
                        </a>
                      </td>
                      <td>{run.status}</td>
                      <td>{run.conclusion || 'Pending'}</td>
                      <td>{run.branch}</td>
                      <td>{new Date(run.createdAt).toLocaleString()}</td>
                      <td>
                        {run.status === 'completed' ? (
                          <button type="button" onClick={() => runAction(run, 'rerun')}>
                            Rerun
                          </button>
                        ) : (
                          <button type="button" onClick={() => runAction(run, 'cancel')}>
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No workflow runs returned by GitHub.</p>
            )}
            <p>
              {connection?.connected
                ? `${workflows.length} workflows available. Refreshed every 30 seconds.`
                : ''}
            </p>
            {connection?.connected && workflows.length > 0 && (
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
                      <option>unit</option>
                      <option>integration</option>
                      <option>component</option>
                      <option>coverage</option>
                    </select>
                  </label>
                )}
                <label>
                  Local operator key
                  <input
                    type="password"
                    required
                    value={operatorKey}
                    onChange={(event) => setOperatorKey(event.target.value)}
                    autoComplete="off"
                  />
                </label>
                <button type="submit">Dispatch selected workflow</button>
              </form>
            )}
          </section>
          <PipelineBuilder />
          <section className="panel" id="lifecycle">
            <div className="section-head">
              <div>
                <h2>Pipeline lifecycle</h2>
                <p>Educational map of the planned quality process.</p>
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
          <section className="panel" id="integrations">
            <h2>Integration status</h2>
            <table>
              <tbody>
                <tr>
                  <th>Service</th>
                  <th>Status</th>
                  <th>Next step</th>
                </tr>
                <tr>
                  <td>Task API</td>
                  <td>{health}</td>
                  <td>Run the API on port 5000</td>
                </tr>
                <tr>
                  <td>GitHub Actions</td>
                  <td>{github}</td>
                  <td>Set backend environment variables</td>
                </tr>
                <tr>
                  <td>Deployments</td>
                  <td>Not configured</td>
                  <td>Configure approved hosting</td>
                </tr>
              </tbody>
            </table>
          </section>
        </div>
      </main>
    </div>
  )
}
