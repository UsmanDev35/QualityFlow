import { describe, expect, it } from 'vitest'
import { createExamplePipeline, createInitialPipeline, workflowYaml } from './pipeline.js'

const nodes = [
  { id: 'job_1', data: { label: 'Test' } },
  { id: 'job_2', data: { label: 'Build' } },
]
describe('pipeline YAML', () => {
  it('generates valid job dependencies from edges', () => {
    const yaml = workflowYaml(nodes, [{ source: 'job_1', target: 'job_2' }])
    expect(yaml).toContain('    needs: [job_1]')
    expect(yaml).toContain('  workflow_dispatch:')
  })
  it('rejects cycles and unknown nodes', () => {
    expect(() =>
      workflowYaml(nodes, [
        { source: 'job_1', target: 'job_2' },
        { source: 'job_2', target: 'job_1' },
      ]),
    ).toThrow(/cycle/)
    expect(() => workflowYaml(nodes, [{ source: 'missing', target: 'job_2' }])).toThrow(/Invalid/)
  })

  it('creates a ready-to-use CI example with triggers, matrix, dependencies and commands', () => {
    const example = createExamplePipeline()
    const yaml = workflowYaml(example.nodes, example.edges, example)

    expect(yaml).toContain('  push:')
    expect(yaml).toContain('  pull_request:')
    expect(yaml).toContain('  workflow_dispatch:')
    expect(yaml).toContain('        os: ["ubuntu-latest", "windows-latest", "macos-latest"]')
    expect(yaml).toContain('        node: ["22", "24"]')
    expect(yaml).toContain('    needs: [job_1]')
    expect(yaml).toContain('          npm run test:unit')
    expect(yaml).toContain('          npm run build')
  })

  it('generates configured standalone jobs, conditions and multi-line commands', () => {
    const initial = createInitialPipeline()
    initial.triggers = { push: true, pullRequest: false, workflowDispatch: false }
    initial.nodes[1].data.runner = 'windows-latest'
    initial.nodes[1].data.nodeVersion = '22'
    initial.nodes[1].data.condition = 'always()'
    initial.nodes[1].data.steps = [{ name: 'Check and test', command: 'npm ci\nnpm run test:unit' }]

    const yaml = workflowYaml(initial.nodes, initial.edges, initial)

    expect(yaml).toContain('  push:')
    expect(yaml).not.toContain('  pull_request:')
    expect(yaml).not.toContain('  workflow_dispatch:')
    expect(yaml).toContain('    if: always()')
    expect(yaml).toContain('    runs-on: windows-latest')
    expect(yaml).toContain('          node-version: "22"')
    expect(yaml).toContain('          npm ci\n          npm run test:unit')
  })

  it('rejects empty triggers, invalid matrix choices, missing commands and invalid connections', () => {
    const initial = createInitialPipeline()
    expect(() =>
      workflowYaml(initial.nodes, initial.edges, {
        ...initial,
        triggers: { push: false, pullRequest: false, workflowDispatch: false },
      }),
    ).toThrow(/trigger/)

    initial.nodes[1].data.matrix = true
    expect(() =>
      workflowYaml(initial.nodes, initial.edges, {
        ...initial,
        matrix: { ...initial.matrix, os: ['self-hosted'] },
      }),
    ).toThrow(/matrix operating system/)

    initial.nodes[1].data.matrix = false
    initial.nodes[1].data.steps = [{ name: 'Empty', command: '' }]
    expect(() => workflowYaml(initial.nodes, initial.edges, initial)).toThrow(/needs a command/)
    expect(() => workflowYaml(nodes, [{ source: 'trigger', target: 'missing' }])).toThrow(
      /trigger connection/,
    )
  })
})
