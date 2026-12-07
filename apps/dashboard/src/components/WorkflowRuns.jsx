import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import RunDetails from './RunDetails.jsx'
import BatchExecution from './BatchExecution.jsx'
import { operatorHeaders } from '../operator-key.js'

async function read(path) {
  const response = await fetch(path)
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(result?.error?.message || `Request failed (${response.status})`)
  return result.data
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

export default function WorkflowRuns({
  workflows,
  connected,
  operatorKey,
  pendingAction,
  onAction,
  refreshKey,
  onSelectionChange,
}) {
  const [branches, setBranches] = useState([])
  const [loadingBranches, setLoadingBranches] = useState(false)
  const [branchPage, setBranchPage] = useState(1)
  const [branchHasNext, setBranchHasNext] = useState(false)
  const [defaultBranch, setDefaultBranch] = useState('main')
  const [branch, setBranch] = useState('')
  const [commits, setCommits] = useState([])
  const [loadingCommits, setLoadingCommits] = useState(false)
  const [commitPage, setCommitPage] = useState(1)
  const [commitHasNext, setCommitHasNext] = useState(false)
  const [commitSha, setCommitSha] = useState('')
  const [status, setStatus] = useState('all')
  const [runs, setRuns] = useState([])
  const [runPage, setRunPage] = useState(1)
  const [runHasNext, setRunHasNext] = useState(false)
  const [expandedRun, setExpandedRun] = useState('')
  const [historyRun, setHistoryRun] = useState('')
  const [historyWorkflow, setHistoryWorkflow] = useState('')
  const [history, setHistory] = useState({})
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [readiness, setReadiness] = useState(null)
  const [batch, setBatch] = useState(null)
  const [batchError, setBatchError] = useState('')
  const [startingBatch, setStartingBatch] = useState(false)
  const [runRefreshKey, setRunRefreshKey] = useState(0)

  useEffect(() => {
    onSelectionChange({ branch, sha: commitSha })
  }, [branch, commitSha, onSelectionChange])
  useEffect(() => {
    if (!connected) return
    read('/api/workflow-readiness')
      .then(setReadiness)
      .catch((cause) => setBatchError(cause.message))
  }, [connected, refreshKey])
  useEffect(() => {
    if (!batch?.id || batch.finished) return
    const timer = setInterval(() => {
      read(`/api/quality-checks/${batch.id}`)
        .then((result) => {
          setBatch(result)
          setRunRefreshKey((value) => value + 1)
        })
        .catch((cause) => setBatchError(cause.message))
    }, 5000)
    return () => clearInterval(timer)
  }, [batch?.id, batch?.finished])

  async function runAll() {
    if (startingBatch || (batch && !batch.finished) || !branch || !commitSha) return
    setStartingBatch(true)
    setBatchError('')
    try {
      const response = await fetch('/api/quality-checks/run-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...operatorHeaders(operatorKey) },
        body: JSON.stringify({ branch, sha: commitSha }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error?.message || 'Dispatch failed.')
      setBatch(result.data)
      setRunRefreshKey((value) => value + 1)
    } catch (cause) {
      setBatchError(cause.message)
    } finally {
      setStartingBatch(false)
    }
  }

  const loadBranches = useCallback(async (page, append = false) => {
    const result = await read(`/api/branches?page=${page}`)
    setBranches((current) => {
      const items = append ? [...current, ...result.items] : result.items
      return [...new Map(items.map((item) => [item.name, item])).values()]
    })
    setBranchHasNext(result.hasNext)
    setBranchPage(page)
    if (!append && result.defaultBranch) {
      setDefaultBranch(result.defaultBranch)
      setBranch((current) => current || result.defaultBranch)
    }
  }, [])

  useEffect(() => {
    if (!connected) return
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) setLoadingBranches(true)
        return loadBranches(1)
      })
      .catch((cause) => {
        if (active) setError(cause.message)
      })
      .finally(() => {
        if (active) setLoadingBranches(false)
      })
    return () => {
      active = false
    }
  }, [connected, loadBranches])

  useEffect(() => {
    if (!connected || !branch) return
    let active = true
    Promise.resolve()
      .then(() => {
        if (active) setLoadingCommits(true)
        return read(`/api/commits?branch=${encodeURIComponent(branch)}&page=1`)
      })
      .then((result) => {
        if (!active) return
        setCommits(result.items)
        setCommitHasNext(result.hasNext)
        setCommitSha(result.items[0]?.sha || '')
      })
      .catch((cause) => {
        if (active) setError(cause.message)
      })
      .finally(() => {
        if (active) setLoadingCommits(false)
      })
    return () => {
      active = false
    }
  }, [branch, connected])

  useEffect(() => {
    if (!connected || !branch || !commitSha) return
    let active = true
    const query = new URLSearchParams({ branch, head_sha: commitSha, status, page: String(runPage) })
    Promise.resolve()
      .then(() => {
        if (active) {
          setLoading(true)
          setError('')
        }
        return read(`/api/runs?${query}`)
      })
      .then((result) => {
        if (!active) return
        setRuns((current) => {
          if (runPage === 1) return result.items
          const byId = new Map(current.map((run) => [String(run.id), run]))
          result.items.forEach((run) => byId.set(String(run.id), run))
          return [...byId.values()]
        })
        setRunHasNext(result.hasNext)
      })
      .catch((cause) => {
        if (active) setError(cause.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [branch, commitSha, status, runPage, connected, refreshKey, runRefreshKey])

  const latestByWorkflow = useMemo(() => {
    const latest = new Map()
    for (const run of runs) {
      const prior = latest.get(String(run.workflowId))
      if (!prior || new Date(run.createdAt) > new Date(prior.createdAt))
        latest.set(String(run.workflowId), run)
    }
    return latest
  }, [runs])

  async function toggleHistory(workflow) {
    const id = String(workflow.id)
    if (historyWorkflow === id) {
      setHistoryWorkflow('')
      return
    }
    setHistoryWorkflow(id)
    setHistoryRun('')
    if (history[id]) return
    const query = new URLSearchParams({
      workflow_id: id,
      branch,
      head_sha: commitSha,
      status: 'all',
      page: '1',
    })
    try {
      const result = await read(`/api/runs?${query}`)
      setHistory((current) => ({
        ...current,
        [id]: {
          ...result,
          items: result.items.filter((run) => String(run.id) !== String(latestByWorkflow.get(id)?.id)),
        },
      }))
    } catch (cause) {
      setError(cause.message)
    }
  }

  async function loadMoreHistory(workflow) {
    const id = String(workflow.id)
    const current = history[id]
    if (!current?.hasNext) return
    const page = current.page + 1
    const query = new URLSearchParams({
      workflow_id: id,
      branch,
      head_sha: commitSha,
      status: 'all',
      page: String(page),
    })
    try {
      const result = await read(`/api/runs?${query}`)
      setHistory((all) => ({ ...all, [id]: { ...result, items: [...current.items, ...result.items] } }))
    } catch (cause) {
      setError(cause.message)
    }
  }

  function selectStatus(value) {
    setStatus(value)
    setRuns([])
    setExpandedRun('')
    setRunPage(1)
    setHistory({})
  }
  const selectedCommit = commits.find((commit) => commit.sha === commitSha)
  const currentBatch = batch?.branch === branch && batch?.sha === commitSha ? batch : null
  function emptyWorkflowState(workflow) {
    if (workflow.path?.endsWith('/oidc-azure.yml'))
      return readiness?.azure || 'Configuration status unavailable'
    if (workflow.path?.endsWith('/self-hosted.yml'))
      return readiness?.selfHosted || 'Runner status unavailable'
    if (workflow.name === 'Dependabot Updates') return readiness?.dependabot || 'GitHub managed workflow'
    if (workflow.path?.endsWith('/artifact-attestation.yml') && readiness?.attestation !== 'ready')
      return readiness?.attestation || 'Configuration status unavailable'
    return status === 'all' ? 'Not triggered' : 'No matching run'
  }

  return (
    <>
      <div className="workflow-filters" aria-label="Workflow run filters">
        <label>
          Branch
          <select
            aria-label="Filter branch"
            value={branch}
            onChange={(event) => {
              setBranch(event.target.value)
              setCommits([])
              setCommitSha('')
              setCommitPage(1)
              setCommitHasNext(false)
              setRuns([])
              setExpandedRun('')
              setHistoryRun('')
              setHistoryWorkflow('')
              setRunPage(1)
              setHistory({})
            }}
          >
            {!branches.length && (
              <option value="">{loadingBranches ? 'Loading branches…' : 'No branches available'}</option>
            )}
            {branches.map((item) => (
              <option value={item.name} key={item.name}>
                {item.name}
                {item.name === defaultBranch ? ' (default)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label>
          Commit
          <select
            aria-label="Filter commit"
            value={commitSha}
            onChange={(event) => {
              setCommitSha(event.target.value)
              setRuns([])
              setExpandedRun('')
              setHistoryRun('')
              setRunPage(1)
              setHistory({})
            }}
            disabled={!commits.length || loadingCommits}
          >
            {!commits.length && (
              <option value="">{loadingCommits ? 'Loading commits…' : 'No commits available'}</option>
            )}
            {commits.map((commit) => (
              <option value={commit.sha} key={commit.sha}>
                {commit.shortSha} · {commit.message}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            aria-label="Filter workflow status"
            value={status}
            onChange={(event) => selectStatus(event.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="completed">Completed</option>
            <option value="in_progress">In progress</option>
            <option value="queued">Queued</option>
          </select>
        </label>
      </div>
      {selectedCommit && (
        <p className="muted selected-commit">
          Showing {branch} at {selectedCommit.shortSha} · {selectedCommit.message}
        </p>
      )}
      <div className="dispatch-form">
        <button
          type="button"
          onClick={runAll}
          disabled={
            !commitSha ||
            operatorKey.length < 16 ||
            pendingAction ||
            startingBatch ||
            Boolean(currentBatch && !currentBatch.finished)
          }
        >
          {startingBatch ? 'Dispatching quality checks…' : 'Run All Quality Checks'}
        </button>
        <span className="muted">
          Dispatches the selected branch only while this commit is its current HEAD.
        </span>
      </div>
      {batchError && (
        <p className="error" role="alert">
          Quality checks: {batchError}
        </p>
      )}
      {currentBatch && <BatchExecution batch={currentBatch} connected={connected} />}
      {readiness && (
        <p className="muted">
          Azure OIDC: {readiness.azure} · Self-hosted runner: {readiness.selfHosted} · Dependabot:{' '}
          {readiness.dependabot} · Provenance: {readiness.attestation}
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          Workflow data: {error}
        </p>
      )}
      {loading && (
        <p className="muted" role="status">
          Loading executions…
        </p>
      )}
      {!loading && !error && workflows.length > 0 && !runs.length && (
        <p className="muted">
          No executions match this branch, commit and status. Check each workflow below.
        </p>
      )}
      {!workflows.length ? (
        <p className="muted">No configured workflows were returned.</p>
      ) : (
        <div className="table-wrap">
          <table className="workflow-table">
            <thead>
              <tr>
                <th>Workflow</th>
                <th>Status</th>
                <th>Conclusion</th>
                <th>Started</th>
                <th>Inspect</th>
                <th>Execution</th>
              </tr>
            </thead>
            <tbody>
              {workflows.map((workflow) => {
                const workflowKey = String(workflow.id)
                const run = latestByWorkflow.get(workflowKey)
                const expanded = run && expandedRun === String(run.id)
                const actionable =
                  run &&
                  (run.status === 'completed' ||
                    ['queued', 'in_progress', 'requested', 'waiting', 'pending'].includes(run.status))
                return (
                  <Fragment key={workflow.id}>
                    <tr className={expanded ? 'run-selected' : undefined}>
                      <td>
                        <a href={workflow.url} target="_blank" rel="noreferrer">
                          {workflow.name}
                        </a>
                        <small className="subtext">{workflow.path}</small>
                      </td>
                      <td>{run?.status || emptyWorkflowState(workflow)}</td>
                      <td>{run?.conclusion || (run ? 'In progress' : '—')}</td>
                      <td>{run ? formatDate(run.createdAt) : '—'}</td>
                      <td>
                        {run ? (
                          <button
                            type="button"
                            className="secondary-button"
                            aria-expanded={expanded}
                            aria-controls={`run-details-${run.id}`}
                            onClick={() => setExpandedRun(expanded ? '' : String(run.id))}
                          >
                            {expanded ? 'Hide details' : 'View details'}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="workflow-actions">
                        {actionable ? (
                          <button
                            type="button"
                            aria-label={`${run.status === 'completed' ? 'Rerun' : 'Cancel'} ${workflow.name}`}
                            disabled={operatorKey.length < 16 || pendingAction}
                            onClick={() => onAction(run, run.status === 'completed' ? 'rerun' : 'cancel')}
                          >
                            {run.status === 'completed' ? 'Rerun' : 'Cancel'}
                          </button>
                        ) : (
                          <span className="muted">{run ? 'Unavailable' : ''}</span>
                        )}
                        {run && (
                          <button
                            className="secondary-button"
                            type="button"
                            aria-expanded={historyWorkflow === workflowKey}
                            onClick={() => toggleHistory(workflow)}
                          >
                            {historyWorkflow === workflowKey ? 'Hide history' : 'History'}
                          </button>
                        )}
                      </td>
                    </tr>
                    {expanded && (
                      <tr className="run-detail-row">
                        <td colSpan={6}>
                          <RunDetails runId={String(run.id)} connected={connected} refreshKey={refreshKey} />
                        </td>
                      </tr>
                    )}
                    {historyWorkflow === workflowKey && (
                      <tr className="history-row">
                        <td colSpan={6}>
                          <strong>Previous executions</strong>
                          {history[workflowKey]?.items.length ? (
                            <ul>
                              {history[workflowKey].items.map((previous) => (
                                <li key={previous.id}>
                                  <span>
                                    {previous.status} · {previous.conclusion || 'In progress'} ·{' '}
                                    {formatDate(previous.createdAt)} · {previous.sha?.slice(0, 7)}
                                  </span>
                                  <a href={previous.url} target="_blank" rel="noreferrer">
                                    Open run
                                  </a>
                                  <button
                                    type="button"
                                    className="secondary-button"
                                    aria-expanded={historyRun === String(previous.id)}
                                    onClick={() =>
                                      setHistoryRun(
                                        historyRun === String(previous.id) ? '' : String(previous.id),
                                      )
                                    }
                                  >
                                    {historyRun === String(previous.id) ? 'Hide details' : 'Details'}
                                  </button>
                                  {historyRun === String(previous.id) && (
                                    <RunDetails
                                      runId={String(previous.id)}
                                      connected={connected}
                                      refreshKey={refreshKey}
                                    />
                                  )}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="muted">
                              {history[workflowKey]
                                ? 'No previous executions for this workflow.'
                                : 'Loading history…'}
                            </p>
                          )}
                          {history[workflowKey]?.hasNext && (
                            <button
                              type="button"
                              className="secondary-button"
                              onClick={() => loadMoreHistory(workflow)}
                            >
                              Load more history
                            </button>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="workflow-pagination">
        {branchHasNext && (
          <button
            className="secondary-button"
            type="button"
            onClick={() => loadBranches(branchPage + 1, true).catch((cause) => setError(cause.message))}
          >
            More branches
          </button>
        )}
        {commitHasNext && (
          <button
            className="secondary-button"
            type="button"
            onClick={async () => {
              const page = commitPage + 1
              try {
                const result = await read(`/api/commits?branch=${encodeURIComponent(branch)}&page=${page}`)
                setCommits((current) => [...current, ...result.items])
                setCommitPage(page)
                setCommitHasNext(result.hasNext)
              } catch (cause) {
                setError(cause.message)
              }
            }}
          >
            More commits
          </button>
        )}
        {runHasNext && (
          <button
            className="secondary-button"
            type="button"
            onClick={async () => {
              const page = runPage + 1
              setRunPage(page)
            }}
          >
            More executions
          </button>
        )}
      </div>
    </>
  )
}
