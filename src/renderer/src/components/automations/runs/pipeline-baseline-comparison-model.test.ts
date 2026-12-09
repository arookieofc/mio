import { describe, expect, it } from 'vitest'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { RunTask } from './PipelineRunTrace'
import { comparePipelineBaseline, previousCompletedRun } from './pipeline-baseline-comparison-model'

const start = Date.UTC(2026, 11, 5, 10)
const at = (seconds: number) => new Date(start + seconds * 1_000).toISOString()

function pipeline(
  nodes: string[],
  visits: [taskId: string, nodeId: string, round: number][]
): PipelineExecution {
  return {
    graph: {
      nodes: nodes.map((id) => ({ id, name: id.toUpperCase(), prompt: id })),
      edges: [],
      entry: nodes.slice(0, 1),
      maxSteps: 10
    },
    visits: visits.map(([taskId, nodeId, round]) => ({
      taskId,
      nodeId,
      round,
      parents: []
    }))
  }
}

function task(id: string, from: number, to: number): RunTask {
  return {
    id,
    task_title: id,
    status: 'completed',
    deps: '[]',
    created_at: at(from),
    completed_at: at(to)
  }
}

describe('comparePipelineBaseline', () => {
  it('compares real stage durations and aggregates repeated rounds', () => {
    const current = pipeline(
      ['build', 'verify'],
      [
        ['b1', 'build', 1],
        ['b2', 'build', 2],
        ['v1', 'verify', 1]
      ]
    )
    const previous = pipeline(
      ['build', 'verify'],
      [
        ['old-build', 'build', 1],
        ['old-verify', 'verify', 1]
      ]
    )
    const comparison = comparePipelineBaseline({
      current,
      currentTasks: [task('b1', 0, 4), task('b2', 10, 14), task('v1', 4, 9)],
      previous: {
        pipeline: previous,
        tasks: [task('old-build', 0, 6), task('old-verify', 6, 12)]
      }
    })
    expect(comparison).toEqual({
      state: 'known',
      stages: [
        {
          nodeId: 'build',
          nodeName: 'BUILD',
          currentMs: 8_000,
          previousMs: 6_000,
          deltaMs: 2_000,
          currentRounds: 2,
          previousRounds: 1
        },
        {
          nodeId: 'verify',
          nodeName: 'VERIFY',
          currentMs: 5_000,
          previousMs: 6_000,
          deltaMs: -1_000,
          currentRounds: 1,
          previousRounds: 1
        }
      ],
      onlyCurrent: [],
      onlyPrevious: []
    })
  })

  it('keeps stages that only one run recorded out of the comparison', () => {
    const comparison = comparePipelineBaseline({
      current: pipeline(
        ['build', 'verify'],
        [
          ['b1', 'build', 1],
          ['v1', 'verify', 1]
        ]
      ),
      currentTasks: [task('b1', 0, 2), task('v1', 2, 3)],
      previous: {
        pipeline: pipeline(
          ['build', 'docs'],
          [
            ['old-build', 'build', 1],
            ['old-docs', 'docs', 1]
          ]
        ),
        tasks: [task('old-build', 0, 1), task('old-docs', 1, 2)]
      }
    })
    expect(comparison?.stages.map(({ nodeId }) => nodeId)).toEqual(['build'])
    expect(comparison?.onlyCurrent).toEqual(['verify'])
    expect(comparison?.onlyPrevious).toEqual(['docs'])
  })

  it('returns undefined without a prior run, shared stages, or complete intervals', () => {
    const current = pipeline(['build'], [['b1', 'build', 1]])
    expect(
      comparePipelineBaseline({
        current,
        currentTasks: [task('b1', 0, 2)],
        previous: undefined
      })
    ).toBeUndefined()
    expect(
      comparePipelineBaseline({
        current,
        currentTasks: [task('b1', 0, 2)],
        previous: {
          pipeline: pipeline(['verify'], [['old', 'verify', 1]]),
          tasks: [task('old', 0, 2)]
        }
      })
    ).toBeUndefined()
    expect(
      comparePipelineBaseline({
        current,
        currentTasks: [{ ...task('b1', 0, 2), completed_at: null }],
        previous: {
          pipeline: pipeline(['build'], [['old', 'build', 1]]),
          tasks: [task('old', 0, 2)]
        }
      })
    ).toBeUndefined()
  })
})

describe('previousCompletedRun', () => {
  const runs = [
    { id: 'current', status: 'dispatched', orchestrationRunId: 'run-current' },
    { id: 'failed', status: 'dispatch_failed', orchestrationRunId: 'run-failed' },
    { id: 'older', status: 'completed', orchestrationRunId: 'run-older' },
    { id: 'oldest', status: 'completed', orchestrationRunId: 'run-oldest' }
  ]

  it('picks the newest earlier completed run with a pipeline id', () => {
    expect(previousCompletedRun(runs, runs[0])?.id).toBe('older')
    expect(previousCompletedRun(runs.slice(1), runs[1])?.id).toBe('older')
  })

  it('does not treat the current run or an id-less row as the baseline', () => {
    expect(previousCompletedRun([runs[0]], runs[0])).toBeUndefined()
    expect(
      previousCompletedRun(
        [runs[0], { id: 'blank', status: 'completed', orchestrationRunId: undefined }],
        runs[0]
      )
    ).toBeUndefined()
  })
})
