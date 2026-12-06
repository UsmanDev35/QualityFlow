import { useEffect, useState } from 'react'
import './App.css'

const blank = { title: '', priority: 'medium', dueDate: '' }
export default function App() {
  const staticPreview = import.meta.env.VITE_PAGES_DEMO === 'true'
  const [tasks, setTasks] = useState([])
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [validationError, setValidationError] = useState('')
  async function load() {
    if (staticPreview) return
    setBusy(true)
    try {
      const response = await fetch('/api/tasks')
      if (!response.ok) throw new Error('Unable to load tasks.')
      setTasks((await response.json()).data)
      setError('')
    } catch (cause) {
      setError(cause.message)
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    if (staticPreview) return
    let active = true
    fetch('/api/tasks')
      .then((response) =>
        response.ok ? response.json() : Promise.reject(new Error('Unable to load tasks.')),
      )
      .then((result) => {
        if (active) {
          setTasks(result.data)
          setBusy(false)
        }
      })
      .catch((cause) => {
        if (active) {
          setError(cause.message)
          setBusy(false)
        }
      })
    return () => {
      active = false
    }
  }, [staticPreview])
  async function request(path, method, body) {
    if (staticPreview) return false
    setBusy(true)
    try {
      const response = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(body && { body: JSON.stringify(body) }),
      })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(
          Object.values(result.error?.details || {}).join(' ') || result.error?.message || 'Request failed.',
        )
      }
      await load()
      setError('')
      return true
    } catch (cause) {
      setError(cause.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  async function save(event) {
    event.preventDefault()
    const titleLength = form.title.trim().length
    if (titleLength < 3 || titleLength > 100) {
      setValidationError('Title must contain 3 to 100 characters after trimming whitespace.')
      return
    }
    setValidationError('')
    const success = await request(
      editing ? `/api/tasks/${editing}` : '/api/tasks',
      editing ? 'PATCH' : 'POST',
      { ...form, dueDate: form.dueDate || null },
    )
    if (success) {
      setForm(blank)
      setEditing(null)
    }
  }
  const shown = tasks.filter(
    (task) =>
      task.title.toLowerCase().includes(search.toLowerCase()) &&
      (status === 'all' || (status === 'completed') === task.completed),
  )
  return (
    <main className="app-shell">
      <header>
        <span className="brand-mark">✓</span>
        <div>
          <strong>QualityFlow</strong>
          <small>Task Manager · Testing target</small>
        </div>
        {!staticPreview && <a href="http://127.0.0.1:5173">Open dashboard ↗</a>}
      </header>
      <section className="page-heading">
        <div>
          <span className="eyebrow">DEMO APPLICATION</span>
          <h1>Tasks</h1>
          <p>Real task data, validation, and API operations for quality engineering demos.</p>
        </div>
        <span className="count">{tasks.length} total tasks</span>
      </section>
      {staticPreview && (
        <section className="panel" role="status">
          <strong>Static GitHub Pages preview</strong>
          <p>
            Live tasks and editing require the local Express API. Run the apps locally to demonstrate CRUD and
            the dashboard.
          </p>
        </section>
      )}
      <div className="columns">
        <section className="panel">
          <h2>{editing ? 'Edit task' : 'Add a task'}</h2>
          <form onSubmit={save}>
            <label>
              Task title
              <input
                required
                minLength="3"
                maxLength="100"
                value={form.title}
                onChange={(event) => {
                  setForm({ ...form, title: event.target.value })
                  setValidationError('')
                }}
                placeholder="e.g. Review CI pipeline"
              />
              {validationError && (
                <span className="error" role="alert">
                  {validationError}
                </span>
              )}
            </label>
            <label>
              Priority
              <select
                value={form.priority}
                onChange={(event) => setForm({ ...form, priority: event.target.value })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label>
              Due date
              <input
                type="date"
                value={form.dueDate}
                onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
              />
            </label>
            <button disabled={busy || staticPreview} type="submit">
              {editing ? 'Save changes' : 'Create task'}
            </button>
            {editing && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setEditing(null)
                  setForm(blank)
                }}
              >
                Cancel editing
              </button>
            )}
          </form>
        </section>
        <section className="panel task-panel">
          <div className="panel-top">
            <h2>All tasks</h2>
            <div className="filters">
              <input
                aria-label="Search tasks"
                placeholder="Search tasks"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              <select
                aria-label="Filter status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>
          {error && (
            <p role="alert" className="error">
              {error}{' '}
              <button className="text-button" onClick={load}>
                Retry
              </button>
            </p>
          )}
          {busy && <p className="muted">Loading…</p>}
          {!busy && shown.length === 0 && !staticPreview && (
            <div className="empty">No tasks match your filters. Add a task to get started.</div>
          )}
          <ul className="tasks">
            {shown.map((task) => (
              <li key={task.id}>
                <input
                  aria-label={`Complete ${task.title}`}
                  type="checkbox"
                  checked={task.completed}
                  onChange={() => request(`/api/tasks/${task.id}`, 'PATCH', { completed: !task.completed })}
                />
                <div className="task-details">
                  <strong className={task.completed ? 'done' : ''}>{task.title}</strong>
                  <small>
                    {task.dueDate ? `Due ${task.dueDate} · ` : ''}
                    <span className={`priority ${task.priority}`}>{task.priority}</span>
                  </small>
                </div>
                <button
                  className="text-button"
                  onClick={() => {
                    setEditing(task.id)
                    setForm({ title: task.title, priority: task.priority, dueDate: task.dueDate || '' })
                  }}
                >
                  Edit
                </button>
                <button
                  className="text-button danger"
                  onClick={() => request(`/api/tasks/${task.id}`, 'DELETE')}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}
