import { describe, expect, it } from 'vitest'
import { workflowYaml } from './pipeline.js'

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
})
