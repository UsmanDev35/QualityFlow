// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@xyflow/react', async () => {
  const { createElement, useState } = await import('react')
  return {
    Background: () => null,
    Controls: () => null,
    ReactFlow: ({ onConnect }) =>
      createElement(
        'button',
        { type: 'button', onClick: () => onConnect({ source: 'job_1', target: 'job_2' }) },
        'Connect job_1 to job_2',
      ),
    addEdge: (connection, edges) => [...edges, { ...connection, id: 'test-edge' }],
    useEdgesState: (initial) => {
      const [edges, setEdges] = useState(initial)
      return [edges, setEdges, () => {}]
    },
    useNodesState: (initial) => {
      const [nodes, setNodes] = useState(initial)
      return [nodes, setNodes, () => {}]
    },
  }
})

import PipelineBuilder from './PipelineBuilder.jsx'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('visual pipeline builder', () => {
  it('loads the CI example and copies its generated YAML', async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    render(<PipelineBuilder />)

    await user.click(screen.getByRole('button', { name: 'Load CI example' }))

    const preview = screen.getByLabelText('Generated workflow YAML')
    expect(preview.textContent).toContain('pull_request:')
    expect(preview.textContent).toContain('macos-latest')
    expect(preview.textContent).toContain('needs: [job_1]')
    await user.click(screen.getByRole('button', { name: 'Copy YAML' }))
    expect(writeText).toHaveBeenCalledWith(preview.textContent)
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy()
  })

  it('connects dependent jobs and rejects incomplete command steps', async () => {
    const user = userEvent.setup()
    render(<PipelineBuilder />)

    await user.click(screen.getByRole('button', { name: 'Add job' }))
    await user.click(screen.getByRole('button', { name: 'Connect job_1 to job_2' }))
    expect(screen.getByLabelText('Generated workflow YAML').textContent).toContain('needs: [job_1]')

    await user.click(screen.getAllByRole('button', { name: 'Add step' })[0])
    const commands = screen.getAllByLabelText('Command')
    await user.clear(commands[1])
    expect(screen.getByRole('alert').textContent).toMatch(/needs a command/)
  })
})
