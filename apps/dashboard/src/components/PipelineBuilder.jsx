import { useCallback, useMemo, useState } from 'react'
import { Background, Controls, ReactFlow, addEdge, useEdgesState, useNodesState } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import {
  createExamplePipeline,
  createInitialPipeline,
  PIPELINE_CONDITIONS,
  PIPELINE_NODE_VERSIONS,
  PIPELINE_RUNNERS,
  workflowYaml,
} from './pipeline.js'

function errorText(error) {
  return error instanceof Error ? error.message : 'Unable to generate workflow YAML.'
}

export default function PipelineBuilder() {
  const [pipeline, setPipeline] = useState(createInitialPipeline)
  const [nodes, setNodes, onNodesChange] = useNodesState(pipeline.nodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(pipeline.edges)
  const [warning, setWarning] = useState('')
  const [copied, setCopied] = useState(false)

  const yamlResult = useMemo(() => {
    try {
      return { yaml: workflowYaml(nodes, edges, pipeline), error: '' }
    } catch (error) {
      return { yaml: '', error: errorText(error) }
    }
  }, [nodes, edges, pipeline])

  const onConnect = useCallback(
    (connection) => {
      try {
        if (connection.target === 'trigger') throw new Error('The workflow trigger cannot depend on a job.')
        const next = addEdge(connection, edges)
        workflowYaml(nodes, next, pipeline)
        setEdges(next)
        setWarning('')
      } catch (error) {
        setWarning(errorText(error))
      }
    },
    [edges, nodes, pipeline, setEdges],
  )

  function updateOptions(update) {
    setPipeline((current) => ({ ...current, ...update }))
  }

  function updateJob(jobId, update) {
    setNodes((current) =>
      current.map((node) => (node.id === jobId ? { ...node, data: { ...node.data, ...update } } : node)),
    )
  }

  function updateStep(jobId, index, update) {
    setNodes((current) =>
      current.map((node) =>
        node.id === jobId
          ? {
              ...node,
              data: {
                ...node.data,
                steps: node.data.steps.map((step, stepIndex) =>
                  stepIndex === index ? { ...step, ...update } : step,
                ),
              },
            }
          : node,
      ),
    )
  }

  function addJob() {
    const jobNumber = Math.max(0, ...nodes.map((node) => Number(node.id.match(/^job_(\d+)$/)?.[1] || 0))) + 1
    setNodes((current) => [
      ...current,
      {
        id: `job_${jobNumber}`,
        data: {
          label: `Job ${jobNumber}`,
          runner: 'ubuntu-latest',
          nodeVersion: '24',
          matrix: false,
          condition: '',
          steps: [{ name: 'Run tests', command: 'npm run test:unit' }],
        },
        position: { x: 260 + (jobNumber - 1) * 50, y: 120 + jobNumber * 70 },
      },
    ])
    setEdges((current) => [
      ...current,
      { id: `trigger-${jobNumber}`, source: 'trigger', target: `job_${jobNumber}` },
    ])
    setWarning('')
  }

  function addStep(jobId) {
    const node = nodes.find((item) => item.id === jobId)
    if (!node) return
    updateJob(jobId, {
      steps: [...node.data.steps, { name: `Step ${node.data.steps.length + 1}`, command: 'npm test' }],
    })
  }

  function loadExample() {
    const example = createExamplePipeline()
    setPipeline(example)
    setNodes(example.nodes)
    setEdges(example.edges)
    setWarning('')
    setCopied(false)
  }

  async function copyYaml() {
    try {
      await navigator.clipboard.writeText(yamlResult.yaml)
      setCopied(true)
      setWarning('')
    } catch {
      setCopied(false)
      setWarning('Clipboard access failed. Select and copy the YAML preview instead.')
    }
  }

  function download() {
    if (!yamlResult.yaml) return
    const url = URL.createObjectURL(new Blob([yamlResult.yaml], { type: 'text/yaml' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'qualityflow-workflow.yml'
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section className="panel pipeline-builder" id="builder">
      <div className="section-head">
        <div>
          <h2>Visual pipeline builder</h2>
          <p>Configure a GitHub Actions workflow, inspect its dependencies and export reviewed YAML.</p>
        </div>
        <div className="builder-actions">
          <button type="button" className="secondary-button" onClick={loadExample}>
            Load CI example
          </button>
          <button type="button" onClick={addJob}>
            Add job
          </button>
        </div>
      </div>

      <div className="builder-options">
        <label>
          Workflow name
          <input
            value={pipeline.name}
            maxLength={100}
            onChange={(event) => updateOptions({ name: event.target.value })}
          />
        </label>
        <label>
          Branch pattern
          <input
            value={pipeline.branches}
            onChange={(event) => updateOptions({ branches: event.target.value })}
            placeholder="main"
          />
        </label>
        <fieldset>
          <legend>Triggers</legend>
          {[
            ['push', 'Push'],
            ['pullRequest', 'Pull request'],
            ['workflowDispatch', 'Manual'],
          ].map(([key, title]) => (
            <label key={key} className="check-option">
              <input
                type="checkbox"
                checked={pipeline.triggers[key]}
                onChange={(event) =>
                  updateOptions({ triggers: { ...pipeline.triggers, [key]: event.target.checked } })
                }
              />
              {title}
            </label>
          ))}
        </fieldset>
      </div>

      <div className="builder-matrix">
        <strong>Matrix defaults for matrix-enabled jobs</strong>
        <div className="matrix-options">
          <fieldset>
            <legend>Operating systems</legend>
            {PIPELINE_RUNNERS.map((runner) => (
              <label key={runner} className="check-option">
                <input
                  type="checkbox"
                  checked={pipeline.matrix.os.includes(runner)}
                  onChange={(event) =>
                    updateOptions({
                      matrix: {
                        ...pipeline.matrix,
                        os: event.target.checked
                          ? [...pipeline.matrix.os, runner]
                          : pipeline.matrix.os.filter((item) => item !== runner),
                      },
                    })
                  }
                />
                {runner}
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend>Node.js versions</legend>
            {PIPELINE_NODE_VERSIONS.map((version) => (
              <label key={version} className="check-option">
                <input
                  type="checkbox"
                  checked={pipeline.matrix.node.includes(version)}
                  onChange={(event) =>
                    updateOptions({
                      matrix: {
                        ...pipeline.matrix,
                        node: event.target.checked
                          ? [...pipeline.matrix.node, version]
                          : pipeline.matrix.node.filter((item) => item !== version),
                      },
                    })
                  }
                />
                {version}
              </label>
            ))}
          </fieldset>
          <label>
            Max parallel
            <input
              type="number"
              min="1"
              max="256"
              value={pipeline.matrix.maxParallel}
              onChange={(event) =>
                updateOptions({ matrix: { ...pipeline.matrix, maxParallel: Number(event.target.value) } })
              }
            />
          </label>
          <label className="check-option">
            <input
              type="checkbox"
              checked={pipeline.matrix.failFast}
              onChange={(event) =>
                updateOptions({ matrix: { ...pipeline.matrix, failFast: event.target.checked } })
              }
            />
            Fail fast
          </label>
        </div>
      </div>

      {warning && (
        <p className="error" role="alert">
          {warning}
        </p>
      )}
      {yamlResult.error && (
        <p className="error" role="alert">
          Workflow validation: {yamlResult.error}
        </p>
      )}

      <div className="pipeline-canvas" aria-label="Pipeline dependency graph">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background />
          <Controls />
        </ReactFlow>
      </div>

      <div className="builder-jobs">
        <h3>Jobs and steps</h3>
        {nodes
          .filter((node) => node.id !== 'trigger')
          .map((node) => (
            <article className="builder-job" key={node.id}>
              <div className="builder-job-grid">
                <label>
                  Job name
                  <input
                    value={node.data.label}
                    maxLength={80}
                    onChange={(event) => updateJob(node.id, { label: event.target.value })}
                  />
                </label>
                <label>
                  Runner
                  <select
                    value={node.data.runner}
                    disabled={node.data.matrix}
                    onChange={(event) => updateJob(node.id, { runner: event.target.value })}
                  >
                    {PIPELINE_RUNNERS.map((runner) => (
                      <option key={runner} value={runner}>
                        {runner}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Node.js
                  <select
                    value={node.data.nodeVersion}
                    disabled={node.data.matrix}
                    onChange={(event) => updateJob(node.id, { nodeVersion: event.target.value })}
                  >
                    {PIPELINE_NODE_VERSIONS.map((version) => (
                      <option key={version} value={version}>
                        {version}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Condition
                  <select
                    value={node.data.condition}
                    onChange={(event) => updateJob(node.id, { condition: event.target.value })}
                  >
                    {PIPELINE_CONDITIONS.map((condition) => (
                      <option key={condition || 'default'} value={condition}>
                        {condition || 'Default (success)'}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="check-option">
                  <input
                    type="checkbox"
                    checked={node.data.matrix}
                    onChange={(event) => updateJob(node.id, { matrix: event.target.checked })}
                  />
                  Use OS and Node matrix
                </label>
              </div>
              <div className="builder-steps">
                {node.data.steps.map((step, index) => (
                  <div className="builder-step" key={`${node.id}-${index}`}>
                    <label>
                      Step name
                      <input
                        value={step.name}
                        maxLength={80}
                        onChange={(event) => updateStep(node.id, index, { name: event.target.value })}
                      />
                    </label>
                    <label>
                      Command
                      <textarea
                        rows={Math.min(5, Math.max(2, step.command.split(/\r?\n/).length))}
                        value={step.command}
                        onChange={(event) => updateStep(node.id, index, { command: event.target.value })}
                      />
                    </label>
                  </div>
                ))}
                <button type="button" className="secondary-button" onClick={() => addStep(node.id)}>
                  Add step
                </button>
              </div>
            </article>
          ))}
      </div>

      <div className="section-head builder-preview-head">
        <div>
          <h3>Generated GitHub Actions YAML</h3>
          <p>Dependencies determine parallel and sequential execution. Review commands before use.</p>
        </div>
        <div className="builder-actions">
          <button type="button" className="secondary-button" onClick={copyYaml} disabled={!yamlResult.yaml}>
            {copied ? 'Copied' : 'Copy YAML'}
          </button>
          <button type="button" onClick={download} disabled={!yamlResult.yaml}>
            Download YAML
          </button>
        </div>
      </div>
      <pre className="yaml-preview" aria-label="Generated workflow YAML">
        {yamlResult.yaml || `# ${yamlResult.error}`}
      </pre>
    </section>
  )
}
