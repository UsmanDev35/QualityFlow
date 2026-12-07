import { useEffect, useState } from 'react'

async function read(path) {
  const response = await fetch(path)
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return (await response.json()).data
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

function duration(start, end) {
  const seconds = Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / 1000))
  if (!Number.isFinite(seconds)) return 'Not reported'
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

export default function RunDetails({ runId, connected, refreshKey, onJobs }) {
  const [run, setRun] = useState(null)
  const [jobs, setJobs] = useState([])
  const [artifacts, setArtifacts] = useState([])
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let active = true
    let timer
    if (!connected || !runId) {
      return () => {
        active = false
      }
    }

    async function refresh() {
      setLoading(true)
      const results = await Promise.allSettled([
        read(`/api/runs/${runId}`),
        read(`/api/runs/${runId}/jobs`),
        read(`/api/runs/${runId}/artifacts`),
      ])
      if (!active) return

      const nextErrors = {}
      if (results[0].status === 'fulfilled') {
        setRun(results[0].value)
        if (results[0].value.status === 'completed') clearInterval(timer)
      } else nextErrors.run = results[0].reason.message
      if (results[1].status === 'fulfilled') {
        setJobs(results[1].value)
        onJobs?.(results[1].value)
      } else nextErrors.jobs = results[1].reason.message
      if (results[2].status === 'fulfilled') setArtifacts(results[2].value)
      else nextErrors.artifacts = results[2].reason.message
      setErrors(nextErrors)
      setLoading(false)
    }

    refresh()
    timer = setInterval(refresh, 30000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [runId, connected, refreshKey, onJobs])

  const emptyMessage = !connected
    ? 'Connect GitHub to view execution details.'
    : 'Select a workflow run to inspect its jobs and steps.'
  const visibleRun = connected && runId ? run : null

  return (
    <div className="run-details" id={`run-details-${runId}`}>
      <section className="run-detail-section" id="execution-machines" aria-live="polite">
        <div className="section-head">
          <div>
            <h2>Execution machines and job details</h2>
            {visibleRun && (
              <p>
                {visibleRun.name} · {visibleRun.branch} · {visibleRun.sha?.slice(0, 8)}
              </p>
            )}
          </div>
          {visibleRun?.url && (
            <a href={visibleRun.url} target="_blank" rel="noreferrer">
              Open run on GitHub ↗
            </a>
          )}
        </div>
        {!runId || !connected ? (
          <p className="muted">{emptyMessage}</p>
        ) : loading ? (
          <p className="muted">Loading run details…</p>
        ) : (
          <>
            {errors.run && <p role="alert">Run details unavailable: {errors.run}</p>}
            {visibleRun && (
              <dl className="run-facts">
                <div>
                  <dt>Status</dt>
                  <dd>{visibleRun.status}</dd>
                </div>
                <div>
                  <dt>Conclusion</dt>
                  <dd>{visibleRun.conclusion || 'In progress'}</dd>
                </div>
                <div>
                  <dt>Started</dt>
                  <dd>{formatDate(visibleRun.createdAt)}</dd>
                </div>
                <div>
                  <dt>Updated</dt>
                  <dd>{formatDate(visibleRun.updatedAt)}</dd>
                </div>
              </dl>
            )}
            {errors.jobs && <p role="alert">Jobs unavailable: {errors.jobs}</p>}
            {!errors.jobs && jobs.length === 0 && (
              <p className="muted">GitHub returned no jobs for this run.</p>
            )}
            {jobs.length > 0 && (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Job</th>
                      <th>Status</th>
                      <th>Conclusion</th>
                      <th>Runner</th>
                      <th>Steps</th>
                    </tr>
                  </thead>
                  <tbody>
                    {jobs.map((job) => (
                      <tr key={job.id}>
                        <td>
                          {job.name}
                          <small className="subtext">
                            {job.startedAt
                              ? `${formatDate(job.startedAt)} · ${duration(job.startedAt, job.completedAt || new Date().toISOString())}`
                              : 'Start not reported'}
                          </small>
                        </td>
                        <td>{job.status}</td>
                        <td>{job.conclusion || 'In progress'}</td>
                        <td>
                          {job.runnerName || 'Not reported'}
                          {job.runnerGroupName && <small className="subtext">{job.runnerGroupName}</small>}
                        </td>
                        <td>
                          <details>
                            <summary>
                              {job.steps.filter((step) => step.status === 'completed').length}/
                              {job.steps.length} steps
                              {job.steps.length
                                ? ` · ${Math.round((job.steps.filter((step) => step.status === 'completed').length / job.steps.length) * 100)}%`
                                : ''}
                            </summary>
                            {job.steps.length ? (
                              <ol className="step-list">
                                {job.steps.map((step) => (
                                  <li key={step.number}>
                                    <span>{step.name}</span>
                                    <span>
                                      {step.status}
                                      {step.conclusion ? ` · ${step.conclusion}` : ''}
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            ) : (
                              <p className="muted">No steps returned.</p>
                            )}
                          </details>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
      <section className="run-detail-section" id="artifacts">
        <h2>Run artifacts</h2>
        {!runId || !connected ? (
          <p className="muted">{emptyMessage}</p>
        ) : loading ? (
          <p className="muted">Loading artifacts…</p>
        ) : errors.artifacts ? (
          <p role="alert">Artifacts unavailable: {errors.artifacts}</p>
        ) : artifacts.length === 0 ? (
          <p className="muted">No artifacts returned for this run.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Size</th>
                  <th>Availability</th>
                  <th>Expires</th>
                </tr>
              </thead>
              <tbody>
                {artifacts.map((artifact) => (
                  <tr key={artifact.id}>
                    <td>{artifact.name}</td>
                    <td>{artifact.sizeBytes.toLocaleString()} bytes</td>
                    <td>{artifact.expired ? 'Expired' : 'Available'}</td>
                    <td>{formatDate(artifact.expiresAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {visibleRun?.url && <p className="muted">Open the run on GitHub to download its artifacts.</p>}
      </section>
    </div>
  )
}
