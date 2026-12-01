import { useMemo, useState } from 'react'
import { workflowYaml } from './pipeline.js'

export default function BasicPipelineBuilder() {
  const [jobs, setJobs] = useState([{ id: 'job_1', data: { label: 'Unit tests' } }])
  const [edges, setEdges] = useState([])
  const [dependency, setDependency] = useState('')
  const [target, setTarget] = useState('')
  const [warning, setWarning] = useState('')
  const yaml = useMemo(() => {
    try {
      return workflowYaml(jobs, edges)
    } catch (error) {
      return `# ${error.message}`
    }
  }, [jobs, edges])
  function connect(event) {
    event.preventDefault()
    try {
      const next = [...edges, { source: dependency, target }]
      workflowYaml(jobs, next)
      setEdges(next)
      setWarning('')
    } catch (error) {
      setWarning(error.message)
    }
  }
  function download() {
    if (yaml.startsWith('#')) return
    const url = URL.createObjectURL(new Blob([yaml], { type: 'text/yaml' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'qualityflow-preview.yml'
    link.click()
    URL.revokeObjectURL(url)
  }
  return (
    <section className="panel" id="builder">
      <div className="section-head">
        <div>
          <h2>Pipeline YAML builder</h2>
          <p>Add jobs and connect dependencies. Review exported YAML before applying it to a repository.</p>
        </div>
        <button
          type="button"
          onClick={() =>
            setJobs((current) => [
              ...current,
              { id: `job_${current.length + 1}`, data: { label: `Job ${current.length + 1}` } },
            ])
          }
        >
          Add job
        </button>
      </div>
      <div className="steps">
        {jobs.map((job) => (
          <div className="step" key={job.id}>
            <span>{job.id}</span>
            <input
              aria-label={`Name for ${job.id}`}
              value={job.data.label}
              onChange={(event) =>
                setJobs((current) =>
                  current.map((item) =>
                    item.id === job.id ? { ...item, data: { label: event.target.value } } : item,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
      <form onSubmit={connect} className="dispatch-form">
        <label>
          Prerequisite
          <select required value={dependency} onChange={(event) => setDependency(event.target.value)}>
            <option value="">Choose a job</option>
            {jobs.map((job) => (
              <option value={job.id} key={job.id}>
                {job.data.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Dependent job
          <select required value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="">Choose a job</option>
            {jobs.map((job) => (
              <option value={job.id} key={job.id}>
                {job.data.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">Add dependency</button>
      </form>
      {warning && <p role="alert">{warning}</p>}
      <p>
        {edges.length
          ? edges.map((edge) => `${edge.source} → ${edge.target}`).join(' · ')
          : 'No job dependencies yet.'}
      </p>
      <div className="section-head">
        <h2>YAML preview</h2>
        <button type="button" onClick={download} disabled={yaml.startsWith('#')}>
          Download YAML
        </button>
      </div>
      <pre style={{ overflowX: 'auto', background: '#f5f7fb', padding: 16 }}>{yaml}</pre>
    </section>
  )
}
