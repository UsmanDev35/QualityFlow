export const PIPELINE_RUNNERS = ['ubuntu-latest', 'windows-latest', 'macos-latest']
export const PIPELINE_NODE_VERSIONS = ['22', '24']
export const PIPELINE_CONDITIONS = ['', 'success()', 'failure()', 'always()', 'cancelled()']
const DEFAULT_STEP = { name: 'Run tests', command: 'npm run test:unit' }

export function createInitialPipeline() {
  return {
    name: 'QualityFlow workflow',
    branches: 'main',
    triggers: { push: false, pullRequest: false, workflowDispatch: true },
    matrix: { os: ['ubuntu-latest'], node: ['24'], failFast: false, maxParallel: 2 },
    nodes: [
      { id: 'trigger', type: 'input', data: { label: 'Workflow triggers' }, position: { x: 20, y: 110 } },
      {
        id: 'job_1',
        data: {
          label: 'Unit tests',
          runner: 'ubuntu-latest',
          nodeVersion: '24',
          matrix: false,
          condition: '',
          steps: [{ ...DEFAULT_STEP }],
        },
        position: { x: 280, y: 110 },
      },
    ],
    edges: [{ id: 'start', source: 'trigger', target: 'job_1' }],
    nextId: 2,
  }
}

export function createExamplePipeline() {
  return {
    name: 'QualityFlow CI Example',
    branches: 'main',
    triggers: { push: true, pullRequest: true, workflowDispatch: true },
    matrix: {
      os: [...PIPELINE_RUNNERS],
      node: [...PIPELINE_NODE_VERSIONS],
      failFast: false,
      maxParallel: 2,
    },
    nodes: [
      {
        id: 'trigger',
        type: 'input',
        data: { label: 'Push, pull request, manual' },
        position: { x: 20, y: 150 },
      },
      {
        id: 'job_1',
        data: {
          label: 'Test matrix',
          runner: 'ubuntu-latest',
          nodeVersion: '24',
          matrix: true,
          condition: '',
          steps: [
            { name: 'Install dependencies', command: 'npm ci' },
            { name: 'Run unit tests', command: 'npm run test:unit' },
          ],
        },
        position: { x: 280, y: 70 },
      },
      {
        id: 'job_2',
        data: {
          label: 'Production build',
          runner: 'ubuntu-latest',
          nodeVersion: '24',
          matrix: false,
          condition: '',
          steps: [
            { name: 'Install dependencies', command: 'npm ci' },
            { name: 'Build applications', command: 'npm run build' },
          ],
        },
        position: { x: 560, y: 150 },
      },
    ],
    edges: [
      { id: 'start', source: 'trigger', target: 'job_1' },
      { id: 'test-build', source: 'job_1', target: 'job_2' },
    ],
    nextId: 3,
  }
}

function quote(value) {
  return JSON.stringify(value)
}

function validateMatrix(matrix, jobs) {
  if (!jobs.some((job) => job.data.matrix)) return
  if (
    !matrix ||
    !Array.isArray(matrix.os) ||
    !matrix.os.length ||
    !Array.isArray(matrix.node) ||
    !matrix.node.length
  )
    throw new Error('Matrix jobs require at least one operating system and Node.js version.')
  if (
    matrix.os.some((runner) => !PIPELINE_RUNNERS.includes(runner)) ||
    new Set(matrix.os).size !== matrix.os.length ||
    matrix.node.some((version) => !PIPELINE_NODE_VERSIONS.includes(String(version))) ||
    new Set(matrix.node.map(String)).size !== matrix.node.length
  )
    throw new Error('Invalid matrix operating system or Node.js version.')
  if (
    typeof matrix.failFast !== 'boolean' ||
    !Number.isInteger(matrix.maxParallel) ||
    matrix.maxParallel < 1 ||
    matrix.maxParallel > 256
  )
    throw new Error('Invalid matrix fail-fast or max-parallel setting.')
}

export function workflowYaml(nodes, edges, options = {}) {
  const jobs = nodes.filter((node) => node.id !== 'trigger')
  const ids = new Set(jobs.map((node) => node.id))
  if (jobs.length === 0) throw new Error('Add at least one job.')
  if (ids.size !== jobs.length || jobs.some((node) => !/^job_[1-9]\d*$/.test(node.id)))
    throw new Error('Invalid or duplicate job identifier.')

  const dependencies = new Map(jobs.map((node) => [node.id, []]))
  for (const edge of edges) {
    if (edge.source === 'trigger') {
      if (!ids.has(edge.target)) throw new Error('Invalid trigger connection.')
      continue
    }
    if (!ids.has(edge.source) || !ids.has(edge.target) || edge.source === edge.target)
      throw new Error('Invalid dependency.')
    const targetDependencies = dependencies.get(edge.target)
    if (!targetDependencies.includes(edge.source)) targetDependencies.push(edge.source)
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

  const name = String(options.name || 'QualityFlow generated workflow').trim()
  if (!name || name.length > 100) throw new Error('Workflow name must be between 1 and 100 characters.')
  const triggers = options.triggers || { push: false, pullRequest: false, workflowDispatch: true }
  if (!triggers.push && !triggers.pullRequest && !triggers.workflowDispatch)
    throw new Error('Select at least one workflow trigger.')
  const branches = String(options.branches || 'main').trim()
  if ((triggers.push || triggers.pullRequest) && !branches)
    throw new Error('Enter a branch pattern for push and pull request triggers.')
  validateMatrix(options.matrix, jobs)

  const lines = [`name: ${quote(name)}`, 'on:']
  if (triggers.push) lines.push('  push:', `    branches: [${quote(branches)}]`)
  if (triggers.pullRequest) lines.push('  pull_request:', `    branches: [${quote(branches)}]`)
  if (triggers.workflowDispatch) lines.push('  workflow_dispatch:')
  lines.push('permissions:', '  contents: read', 'jobs:')

  for (const job of jobs) {
    const data = job.data || {}
    const jobName = String(data.label || '').trim()
    if (!jobName || jobName.length > 80) throw new Error('Job names must be between 1 and 80 characters.')
    if (!PIPELINE_RUNNERS.includes(data.runner || 'ubuntu-latest'))
      throw new Error('Select a supported runner.')
    const nodeVersion = String(data.nodeVersion || '24')
    if (!PIPELINE_NODE_VERSIONS.includes(nodeVersion)) throw new Error('Select Node.js 22 or 24.')
    if (data.condition && !PIPELINE_CONDITIONS.includes(data.condition))
      throw new Error('Select a supported job condition.')
    const steps = data.steps === undefined ? [DEFAULT_STEP] : data.steps
    if (!Array.isArray(steps) || steps.length === 0) throw new Error(`Job "${jobName}" needs a command step.`)
    for (const step of steps) {
      if (!String(step.name || '').trim() || String(step.name).trim().length > 80)
        throw new Error(`Job "${jobName}" has an invalid step name.`)
      if (!String(step.command || '').trim()) throw new Error(`Step "${step.name}" needs a command.`)
    }

    lines.push(`  ${job.id}:`, `    name: ${quote(jobName)}`)
    if (data.condition) lines.push(`    if: ${data.condition}`)
    if (data.matrix) {
      lines.push(
        '    strategy:',
        `      fail-fast: ${options.matrix.failFast}`,
        `      max-parallel: ${options.matrix.maxParallel}`,
        '      matrix:',
        `        os: [${options.matrix.os.map(quote).join(', ')}]`,
        `        node: [${options.matrix.node.map((version) => quote(String(version))).join(', ')}]`,
        '    runs-on: ${{ matrix.os }}',
      )
    } else {
      lines.push(`    runs-on: ${data.runner || 'ubuntu-latest'}`)
    }
    const needs = dependencies.get(job.id)
    if (needs.length) lines.push(`    needs: [${needs.join(', ')}]`)
    lines.push(
      '    steps:',
      '      - name: Check out source',
      '        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
      '      - name: Set up Node.js',
      '        uses: actions/setup-node@820762786026740c76f36085b0efc47a31fe5020 # v7.0.0',
      '        with:',
      `          node-version: ${data.matrix ? '${{ matrix.node }}' : quote(nodeVersion)}`,
      '          cache: npm',
      '          cache-dependency-path: package-lock.json',
    )
    for (const step of steps) {
      lines.push(`      - name: ${quote(String(step.name).trim())}`, '        run: |')
      lines.push(
        ...String(step.command)
          .trimEnd()
          .split(/\r?\n/)
          .map((line) => `          ${line}`),
      )
    }
  }
  return `${lines.join('\n')}\n`
}
