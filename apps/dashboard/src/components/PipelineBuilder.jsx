import { useCallback, useMemo, useState } from 'react'
import { Background, Controls, ReactFlow, addEdge, useEdgesState, useNodesState } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { workflowYaml } from './pipeline.js'

const initialNodes = [
  { id: 'trigger', type: 'input', data: { label: 'Manual trigger' }, position: { x: 20, y: 110 } },
  { id: 'job_1', data: { label: 'Unit tests' }, position: { x: 280, y: 110 } },
]
const initialEdges = [{ id: 'start', source: 'trigger', target: 'job_1' }]

export default function PipelineBuilder() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges)
  const [warning, setWarning] = useState('')
  const [counter, setCounter] = useState(2)
  const onConnect = useCallback(
    (connection) => {
      try {
        if (connection.target === 'trigger') throw new Error('The trigger cannot depend on a job.')
        const next = addEdge(connection, edges)
        workflowYaml(nodes, next)
        setEdges(next)
        setWarning('')
      } catch (error) {
        setWarning(error.message)
      }
    },
    [edges, nodes, setEdges],
  )
  const yaml = useMemo(() => {
    try {
      return workflowYaml(nodes, edges)
    } catch (error) {
      return `# ${error.message}`
    }
  }, [nodes, edges])
  function addJob() {
    setNodes((current) => [
      ...current,
      {
        id: `job_${counter}`,
        data: { label: `Job ${counter}` },
        position: { x: 260 + (counter - 1) * 40, y: 110 + counter * 75 },
      },
    ])
    setCounter((value) => value + 1)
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
          <h2>Visual pipeline builder</h2>
          <p>
            Drag jobs and connect dependencies. Exported YAML needs review before applying it to a repository.
          </p>
        </div>
        <button type="button" onClick={addJob}>
          Add job
        </button>
      </div>
      {warning && <p role="alert">{warning}</p>}
      <div style={{ height: 320, border: '1px solid #e4e9f1', marginTop: 18 }}>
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
      <div className="section-head" style={{ marginTop: 20 }}>
        <h2>YAML preview</h2>
        <button type="button" onClick={download} disabled={yaml.startsWith('#')}>
          Download YAML
        </button>
      </div>
      <pre style={{ overflowX: 'auto', background: '#f5f7fb', padding: 16 }}>{yaml}</pre>
    </section>
  )
}
