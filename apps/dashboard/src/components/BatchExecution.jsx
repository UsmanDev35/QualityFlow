import { useEffect, useState } from 'react'
import RunDetails from './RunDetails.jsx'

const terminal = new Set(['completed', 'dispatch_error', 'unavailable'])
const active = new Set(['in_progress', 'requested', 'waiting', 'pending'])

function outcome(item) {
  if (item.state === 'dispatch_error') return 'failed'
  if (item.state === 'unavailable') return 'skipped'
  if (item.state === 'completed') return item.conclusion || 'completed'
  if (active.has(item.state)) return 'running'
  return 'queued'
}

function elapsed(start, end) {
  const seconds = Math.max(0, Math.floor((Date.parse(end) - Date.parse(start)) / 1000))
  if (!Number.isFinite(seconds)) return 'Not reported'
  return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`
}

function statusIcon(state) {
  if (state === 'success') return '✓'
  if (state === 'failure' || state === 'failed' || state === 'timed_out' || state === 'action_required')
    return '×'
  if (state === 'running') return '◌'
  if (state === 'cancelled') return '⊘'
  return '○'
}

function BatchRow({ item, connected, now }) {
  const [expanded, setExpanded] = useState(false)
  const [jobs, setJobs] = useState(null)
  const result = outcome(item)
  const completedJobs = jobs?.filter((job) => job.status === 'completed').length || 0
  const jobProgress = jobs?.length ? Math.round((completedJobs / jobs.length) * 100) : null

  return (
    <div className={`batch-row batch-${result}`}>
      <div className="batch-row-main">
        <span className={`batch-icon batch-${result}`} aria-hidden="true">
          {statusIcon(result)}
        </span>
        <div className="batch-row-title">
          <strong>{item.name}</strong>
          <small>
            {item.createdAt
              ? `Started ${new Date(item.createdAt).toLocaleString()} · ${elapsed(item.createdAt, item.state === 'completed' ? item.updatedAt || now : now)}`
              : item.state === 'accepted'
                ? 'Awaiting GitHub execution'
                : 'Start time not reported'}
          </small>
        </div>
        <span className={`batch-badge batch-${result}`}>
          {item.state === 'completed'
            ? result
            : item.state === 'accepted'
              ? 'Awaiting execution'
              : item.state === 'dispatch_error'
                ? 'Dispatch failed'
                : item.state === 'unavailable'
                  ? 'Skipped'
                  : item.state}
        </span>
        <span className="batch-job-progress">
          {jobs
            ? jobs.length
              ? `${completedJobs}/${jobs.length} reported jobs · ${jobProgress}%`
              : 'Jobs not reported yet'
            : item.runId
              ? 'Jobs: expand to inspect'
              : 'Jobs pending'}
        </span>
        {item.url && (
          <a href={item.url} target="_blank" rel="noreferrer">
            GitHub ↗
          </a>
        )}
        {item.runId && (
          <button
            type="button"
            className="secondary-button"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? 'Collapse' : 'Expand'}
          </button>
        )}
      </div>
      {result === 'running' && <div className="batch-row-loading" aria-hidden="true" />}
      {item.error && <p className="batch-row-error">{item.error}</p>}
      {expanded && item.runId && (
        <RunDetails runId={String(item.runId)} connected={connected} refreshKey={0} onJobs={setJobs} />
      )}
    </div>
  )
}

export default function BatchExecution({ batch, connected }) {
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => {
    if (batch.finished) return
    const timer = setInterval(() => setNow(new Date().toISOString()), 1000)
    return () => clearInterval(timer)
  }, [batch.finished])
  const counts = { success: 0, failed: 0, running: 0, queued: 0, skipped: 0, cancelled: 0 }
  for (const item of batch.items) {
    const result = outcome(item)
    if (result === 'success') counts.success++
    else if (['failure', 'failed', 'timed_out', 'action_required', 'startup_failure'].includes(result))
      counts.failed++
    else if (result === 'cancelled') counts.cancelled++
    else if (result === 'skipped' || result === 'neutral') counts.skipped++
    else if (result === 'running') counts.running++
    else counts.queued++
  }
  const total = batch.items.length
  const done = batch.items.filter((item) => terminal.has(item.state)).length
  const percent = total ? Math.round((done / total) * 100) : 0
  const overall = !batch.finished
    ? 'Running'
    : counts.failed
      ? 'Failed'
      : counts.cancelled
        ? 'Cancelled'
        : counts.success
          ? 'Completed'
          : 'Finished'
  return (
    <section className="batch-panel" aria-label="Run All Quality Checks progress">
      <div className="batch-panel-head">
        <div>
          <small>
            LIVE EXECUTION · {batch.branch} · {batch.sha.slice(0, 7)}
          </small>
          <h3>{overall}</h3>
          <span className="muted">
            Elapsed {elapsed(batch.startedAt || batch.items[0]?.dispatchedAt, batch.finishedAt || now)}
          </span>
        </div>
        <strong>{percent}% complete</strong>
      </div>
      <div
        className="batch-progress"
        role="progressbar"
        aria-label="Workflow completion"
        aria-valuenow={percent}
        aria-valuemin="0"
        aria-valuemax="100"
      >
        <span style={{ width: `${percent}%` }} className={batch.finished ? '' : 'batch-progress-active'} />
      </div>
      <p className="batch-counts">
        {total} workflows · {counts.success} successful · {counts.failed} failed · {counts.running} running ·{' '}
        {counts.queued} queued · {counts.skipped} skipped · {counts.cancelled} cancelled
      </p>
      {batch.finished && (
        <p className="batch-final">
          Finished: {counts.success} succeeded, {counts.failed} failed, {counts.skipped} skipped and{' '}
          {counts.cancelled} cancelled. {done}/{total} workflows reached a terminal state.
        </p>
      )}
      <div className="batch-rows">
        {batch.items.map((item) => (
          <BatchRow key={item.file} item={item} connected={connected} now={now} />
        ))}
      </div>
    </section>
  )
}
