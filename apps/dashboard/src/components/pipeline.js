export function workflowYaml(nodes, edges) {
  const jobs = nodes.filter((node) => node.id !== 'trigger')
  const ids = new Set(jobs.map((node) => node.id))
  if (jobs.length === 0) throw new Error('Add at least one job.')
  if (jobs.some((node) => !/^job_[1-9]\d*$/.test(node.id))) throw new Error('Invalid job identifier.')
  const dependencies = new Map(jobs.map((node) => [node.id, []]))
  for (const edge of edges) {
    if (edge.source === 'trigger') continue
    if (!ids.has(edge.source) || !ids.has(edge.target) || edge.source === edge.target)
      throw new Error('Invalid dependency.')
    dependencies.get(edge.target).push(edge.source)
  }
  const visiting = new Set()
  const visited = new Set()
  function visit(id) {
    if (visiting.has(id)) throw new Error('Job dependency cycle detected.')
    if (visited.has(id)) return
    visiting.add(id)
    for (const prerequisite of dependencies.get(id)) visit(prerequisite)
    visiting.delete(id)
    visited.add(id)
  }
  for (const job of jobs) visit(job.id)
  const lines = [
    'name: QualityFlow generated workflow',
    'on:',
    '  workflow_dispatch:',
    'permissions:',
    '  contents: read',
    'jobs:',
  ]
  for (const job of jobs) {
    lines.push(
      `  ${job.id}:`,
      `    name: ${JSON.stringify(String(job.data.label).slice(0, 80))}`,
      '    runs-on: ubuntu-latest',
    )
    const needs = [...new Set(dependencies.get(job.id))]
    if (needs.length) lines.push(`    needs: [${needs.join(', ')}]`)
    lines.push(
      '    steps:',
      '      - name: Check out code',
      '        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
      '      - name: Set up dependencies',
      '        uses: ./.github/actions/setup-environment',
      '      - name: Run tests',
      '        run: npm run test:unit',
    )
  }
  return `${lines.join('\n')}\n`
}
