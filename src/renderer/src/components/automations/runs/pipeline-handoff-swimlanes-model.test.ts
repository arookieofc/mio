import { describe, expect, it } from 'vitest'
import type { PipelineGraph } from '../../../../../shared/automations/automation-pipeline'
import { buildPipelineHandoffSwimlanes } from './pipeline-handoff-swimlanes-model'

const graph: PipelineGraph = {
  entry: ['plan'],
  maxSteps: 20,
  nodes: [
    { id: 'plan', name: 'Plan', prompt: 'Plan.' },
    { id: 'code', name: 'Code', prompt: 'Code.', workerLaunch: { agent: 'codex' } },
    {
      id: 'gate',
      name: 'CI',
      prompt: 'CI.',
      githubGate: { kind: 'merge', merged: 'a', changed: 'b' }
    },
    { id: 'ship', name: 'Ship', prompt: 'Ship.' }
  ],
  edges: [
    { from: 'plan', to: 'code' },
    { from: 'code', to: 'gate' },
    { from: 'gate', to: 'ship' }
  ]
}

describe('buildPipelineHandoffSwimlanes', () => {
  it('derives lanes from graph nodes instead of a fixed role list', () => {
    const swimlanes = buildPipelineHandoffSwimlanes({ graph, visits: [], tasks: [] })
    expect(swimlanes.lanes.map((lane) => lane.id)).toEqual(['plan', 'code', 'gate', 'ship'])
    expect(swimlanes.lanes[1]).toMatchObject({ role: 'worker', agent: 'codex' })
    expect(swimlanes.lanes[2]?.role).toBe('gate')
    expect(swimlanes.hasGitHubGate).toBe(false)
  })

  it('keeps an approved GitHub gate distinct from a completed block', () => {
    const swimlanes = buildPipelineHandoffSwimlanes({
      graph,
      visits: [
        {
          taskId: 't1',
          nodeId: 'gate',
          round: 1,
          parents: ['t0'],
          github: {
            kind: 'checks',
            state: 'passed',
            number: 7,
            base: 'main',
            headSha: 'a'.repeat(40),
            url: 'https://github.com/o/r/pull/7',
            observedAt: 10,
            checks: []
          }
        }
      ],
      tasks: [{ id: 't1', status: 'completed' }]
    })
    expect(swimlanes.hasGitHubGate).toBe(true)
    // An approved gate that has not routed yet is not the same fact as a finished visit.
    expect(swimlanes.blocks[0]?.status).toBe('approved-waiting')
    expect(swimlanes.gates[0]).toMatchObject({ kind: 'github', state: 'approved' })
  })

  it('marks a held visit as held and never as completed or approved', () => {
    const swimlanes = buildPipelineHandoffSwimlanes({
      graph,
      visits: [{ taskId: 't1', nodeId: 'code', round: 1, parents: [], hold: 'Review the plan.' }],
      tasks: [{ id: 't1', status: 'completed' }]
    })
    expect(swimlanes.blocks[0]?.status).toBe('held')
    expect(swimlanes.blocks[0]?.decision).toBe('input')
    expect(swimlanes.gates[0]).toMatchObject({ kind: 'hold', state: 'pending' })
  })

  it('links handoffs from real parents and next nodes, ignoring unknown targets', () => {
    const swimlanes = buildPipelineHandoffSwimlanes({
      graph,
      visits: [
        { taskId: 'a', nodeId: 'plan', round: 1, parents: [], next: ['code'] },
        { taskId: 'b', nodeId: 'code', round: 1, parents: ['a'], next: ['missing'] },
        { taskId: 'c', nodeId: 'code', round: 2, parents: ['b'], next: [] }
      ],
      tasks: [
        { id: 'a', status: 'completed' },
        { id: 'b', status: 'completed' },
        { id: 'c', status: 'dispatched', dispatch_id: 'd-c' }
      ],
      workers: [
        {
          dispatchId: 'd-c',
          taskId: 'c',
          runId: 'r',
          title: 'Code',
          agent: 'codex',
          state: 'working',
          liveness: 'live',
          host: 'local',
          worktreeId: null,
          chatSessionId: null,
          paneKey: null,
          startedAt: 1,
          settledAt: null
        }
      ]
    })
    expect(swimlanes.handoffs.map((handoff) => [handoff.fromBlockId, handoff.toBlockId])).toEqual([
      [swimlanes.blocks[0]?.id, swimlanes.blocks[1]?.id],
      [swimlanes.blocks[1]?.id, swimlanes.blocks[2]?.id]
    ])
    expect(swimlanes.blocks[2]?.status).toBe('working')
    expect(swimlanes.blocks[2]?.worker?.dispatchId).toBe('d-c')
  })

  it('reports a stopped run as held rather than ready', () => {
    const swimlanes = buildPipelineHandoffSwimlanes({
      graph,
      visits: [{ taskId: 't1', nodeId: 'plan', round: 1, parents: [] }],
      tasks: [{ id: 't1', status: 'ready' }],
      stopped: 'Run stopped.'
    })
    expect(swimlanes.blocks[0]?.status).toBe('held')
    expect(swimlanes.stopped).toBe('Run stopped.')
  })
})
