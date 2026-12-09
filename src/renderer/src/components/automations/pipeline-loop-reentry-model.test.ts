import { describe, expect, it } from 'vitest'
import type { PipelineVisit } from '../../../../shared/automations/automation-pipeline'
import { pipelineLoopReentryEdges, pipelineLoopReentryKey } from './pipeline-loop-reentry-model'

const graph = {
  nodes: [{ id: 'plan' }, { id: 'build' }, { id: 'review' }],
  edges: [
    { from: 'plan', to: 'build' },
    { from: 'build', to: 'review' },
    { from: 'review', to: 'build' }
  ]
}

function visit(
  overrides: Partial<PipelineVisit> & Pick<PipelineVisit, 'taskId' | 'nodeId'>
): PipelineVisit {
  return { round: 1, parents: [], ...overrides }
}

describe('pipeline loop re-entry model', () => {
  it('counts full graph rounds on the back edge and keeps multi-round reasons', () => {
    const visits = [
      visit({ taskId: 'plan-1', nodeId: 'plan' }),
      visit({ taskId: 'build-1', nodeId: 'build', parents: ['plan-1'] }),
      visit({
        taskId: 'review-1',
        nodeId: 'review',
        parents: ['build-1'],
        routeEvidence: { by: 'mio', at: 20 },
        test: {
          command: 'pnpm test',
          exitCode: 1,
          timedOut: false,
          durationMs: 1200,
          stdout: '',
          stderr: 'failed',
          stdoutTruncated: false,
          stderrTruncated: false,
          error: null,
          startedAt: 10,
          completedAt: 20,
          headSha: 'abc'
        }
      }),
      visit({
        taskId: 'build-2',
        nodeId: 'build',
        round: 2,
        parents: ['review-1']
      }),
      // A same-node retry is not a graph round and never tallies as a re-entry.
      visit({
        taskId: 'build-2-retry',
        nodeId: 'build',
        round: 2,
        parents: ['review-1'],
        retryAttempt: 2
      }),
      visit({
        taskId: 'review-2',
        nodeId: 'review',
        round: 2,
        parents: ['build-2'],
        hold: 'Needs approval'
      }),
      visit({
        taskId: 'build-3',
        nodeId: 'build',
        round: 3,
        parents: ['review-2']
      })
    ]

    const [loop] = pipelineLoopReentryEdges({ graph, visits })

    expect(pipelineLoopReentryKey(loop)).toBe('review:build')
    expect(loop.count).toBe(2)
    expect(loop.workerRetries).toBe(1)
    expect(loop.rounds.map((round) => round.round)).toEqual([2, 3])
    expect(loop.rounds.map((round) => round.reasons)).toEqual([['test-failed'], ['hold']])
    expect(loop.rounds[0].at).toBe(20)
  })

  it('records a failed worker as the reason a loop came back', () => {
    const visits = [
      visit({ taskId: 'review-1', nodeId: 'review' }),
      visit({ taskId: 'build-1', nodeId: 'build' }),
      visit({ taskId: 'review-2', nodeId: 'review', round: 2, parents: ['build-1'] }),
      visit({ taskId: 'build-2', nodeId: 'build', round: 2, parents: ['review-2'] })
    ]

    const [loop] = pipelineLoopReentryEdges({
      graph,
      visits,
      taskStatuses: new Map([['review-2', 'failed']])
    })

    expect(loop.rounds).toHaveLength(1)
    expect(loop.rounds[0].reasons).toEqual(['failed'])
  })

  it('finds no loop edges on a linear graph', () => {
    const linear = {
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [{ from: 'a', to: 'b' }]
    }
    const visits = [
      visit({ taskId: 'a-1', nodeId: 'a' }),
      visit({ taskId: 'b-1', nodeId: 'b', parents: ['a-1'] })
    ]

    expect(pipelineLoopReentryEdges({ graph: linear, visits })).toEqual([])
  })

  it('reports no re-entry when a run stops before taking the back edge', () => {
    const visits = [
      visit({ taskId: 'plan-1', nodeId: 'plan' }),
      visit({ taskId: 'build-1', nodeId: 'build', parents: ['plan-1'] }),
      visit({ taskId: 'review-1', nodeId: 'review', parents: ['build-1'], hold: 'Needs input' })
    ]

    expect(pipelineLoopReentryEdges({ graph, visits })).toEqual([])
  })
})
