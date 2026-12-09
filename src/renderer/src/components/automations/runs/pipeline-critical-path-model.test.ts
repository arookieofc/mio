import { describe, expect, it } from 'vitest'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import {
  computePipelineCriticalPath,
  projectPipelineTimeline,
  pipelineTaskInterval
} from './pipeline-critical-path-model'

describe('visit instance critical path', () => {
  it('uses task IDs through parallel branches and a repeated node', () => {
    const visits: PipelineVisit[] = [
      { taskId: 'build-2', nodeId: 'build', round: 2, parents: ['verify', 'publish'] },
      { taskId: 'publish', nodeId: 'publish', round: 1, parents: ['build-1'] },
      { taskId: 'build-1', nodeId: 'build', round: 1, parents: [] },
      { taskId: 'verify', nodeId: 'verify', round: 1, parents: ['build-1'] }
    ]
    const result = computePipelineCriticalPath(
      visits,
      new Map([
        ['build-1', 10],
        ['verify', 20],
        ['publish', 8],
        ['build-2', 5]
      ])
    )
    expect(result).toEqual({
      state: 'known',
      durationMs: 35,
      visits: new Map([
        ['build-1', { es: 0, ef: 10, ls: 0, lf: 10, slack: 0, critical: true }],
        ['verify', { es: 10, ef: 30, ls: 10, lf: 30, slack: 0, critical: true }],
        ['publish', { es: 10, ef: 18, ls: 22, lf: 30, slack: 12, critical: false }],
        ['build-2', { es: 30, ef: 35, ls: 30, lf: 35, slack: 0, critical: true }]
      ])
    })
  })

  it('marks tied paths within floating-point tolerance', () => {
    const result = computePipelineCriticalPath(
      [
        { taskId: 'a', parents: [] },
        { taskId: 'b', parents: ['a'] },
        { taskId: 'c', parents: [] }
      ],
      new Map([
        ['a', 0.1],
        ['b', 0.2],
        ['c', 0.3]
      ])
    )
    expect(result.state === 'known' && result.visits.get('c')?.critical).toBe(true)
    expect(result.state === 'known' && result.visits.get('c')?.slack).toBe(0)
  })

  it('rejects cycles, dangling parents and visits without complete durations', () => {
    const a = { taskId: 'a', parents: ['b'] }
    const b = { taskId: 'b', parents: ['a'] }
    expect(computePipelineCriticalPath([a, b], new Map())).toEqual({ state: 'cycle' })
    expect(computePipelineCriticalPath([a], new Map([['a', 1]]))).toEqual({
      state: 'missing-parent'
    })
    expect(computePipelineCriticalPath([{ ...a, parents: [] }], new Map())).toEqual({
      state: 'missing-time'
    })
  })

  it('keeps legacy UTC times and leaves missing and other-clock spans off the axis', () => {
    const visit = { taskId: 'a', nodeId: 'build', round: 1, parents: [] }
    const task = {
      id: 'a',
      task_title: null,
      status: 'completed',
      deps: '[]',
      created_at: '2026-12-05 10:00:00'
    }
    const completed = { ...task, completed_at: '2026-12-05T10:00:05Z' }
    expect(pipelineTaskInterval(completed)).toEqual({
      start: Date.UTC(2026, 11, 5, 10),
      end: Date.UTC(2026, 11, 5, 10, 0, 5)
    })
    const result = projectPipelineTimeline(
      [visit],
      [task],
      [
        {
          dispatchId: 'remote',
          taskId: 'a',
          runId: 'run',
          title: 'Build',
          agent: null,
          state: 'completed',
          liveness: 'exited',
          host: 'remote',
          worktreeId: null,
          paneKey: null,
          chatSessionId: null,
          startedAt: 100,
          settledAt: 500
        }
      ]
    )
    expect(result.spans.map(({ missing }) => missing)).toEqual(['time', 'clock'])
    expect(result.window).toBeUndefined()
    expect(result.criticalPath).toEqual({ state: 'missing-time' })
  })
})
