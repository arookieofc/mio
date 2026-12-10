import { describe, expect, it } from 'vitest'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import {
  pipelineVisitFailureEvidence,
  pipelineVisitTimeSplit,
  splitPipelineWallClock
} from './pipeline-visit-diagnostics-model'

const task = { id: 'a', task_title: null, status: 'failed', deps: '[]' }
const visit: PipelineVisit = { taskId: 'a', nodeId: 'test', round: 1, parents: [] }
const failedTest = {
  command: 'pnpm test',
  exitCode: 2,
  timedOut: false,
  durationMs: 20,
  stdout: '',
  stderr: 'assertion failed',
  stdoutTruncated: false,
  stderrTruncated: false,
  error: null,
  startedAt: 40,
  completedAt: 60
}

describe('visit diagnostics', () => {
  it('clips intervals and counts nested and overlapping work only once', () => {
    const totals = splitPipelineWallClock({ start: 0, end: 100 }, [
      { category: 'working', start: -5, end: 70 },
      { category: 'tool', start: 15, end: 45 },
      { category: 'tool', start: 35, end: 60 },
      { category: 'waiting', start: 40, end: 50 },
      { category: 'waiting', start: 95, end: 120 },
      { category: 'working', start: 58, end: 25 }
    ])
    expect(totals).toEqual({ working: 25, tool: 35, waiting: 15, unattributed: 25 })
  })

  it('leaves missing activity unattributed and labels a test-duration fallback', () => {
    const timedTask = {
      ...task,
      created_at: '1970-01-01T00:00:00.000Z',
      completed_at: '1970-01-01T00:00:00.100Z'
    }
    expect(pipelineVisitTimeSplit(timedTask, visit)).toEqual({
      scope: 'visit',
      totalMs: 100,
      totals: { working: 0, tool: 0, waiting: 0, unattributed: 100 }
    })
    expect(
      pipelineVisitTimeSplit(task, {
        ...visit,
        test: { ...failedTest, startedAt: Number.NaN }
      })
    ).toEqual({
      scope: 'test',
      totalMs: 20,
      totals: { working: 0, tool: 20, waiting: 0, unattributed: 0 }
    })
  })

  it('uses only bounded worker journal activity within the dispatch', () => {
    const totals = pipelineVisitTimeSplit(
      { ...task, created_at: '1970-01-01T00:00:00.000Z', completed_at: '1970-01-01T00:00:00.100Z' },
      visit,
      { start: 10, end: 80 },
      [
        {
          itemId: 'turn',
          revision: 2,
          sequence: 1,
          observedAt: 10,
          body: { kind: 'turn', turnId: 't', state: 'completed', startedAt: 10, completedAt: 35 }
        },
        {
          itemId: 'question',
          revision: 2,
          sequence: 2,
          observedAt: 20,
          body: {
            kind: 'question',
            question: 'Continue?',
            options: [],
            resolution: {
              state: 'resolved',
              selectedOptionId: null,
              resolvedBy: null,
              resolvedAt: 25
            }
          }
        },
        {
          itemId: 'other',
          revision: 1,
          sequence: 3,
          observedAt: 40,
          body: {
            kind: 'turn',
            turnId: 'other',
            state: 'completed',
            startedAt: 40,
            completedAt: 70
          }
        },
        {
          itemId: 'tool',
          revision: 1,
          sequence: 4,
          observedAt: 55,
          body: { kind: 'tool-call', name: 'Shell', input: null, state: 'completed', durationMs: 5 }
        }
      ]
    )
    expect(totals?.totals).toEqual({ working: 20, waiting: 5, tool: 0, unattributed: 75 })
  })

  it('retains separate recorded failure signals and leaves unknown failures open', () => {
    const evidence = pipelineVisitFailureEvidence(
      { ...task, result: 'Original report' },
      {
        ...visit,
        test: failedTest,
        github: {
          kind: 'checks',
          state: 'failed',
          number: 1,
          base: 'main',
          headSha: 'abc',
          url: 'https://github.com/mio/fixture/pull/1',
          observedAt: 80,
          checks: [
            { name: 'Smoke', state: 'failed' },
            { name: 'Build', state: 'passed' }
          ]
        }
      }
    )
    expect(evidence?.signals.map(({ kind }) => kind)).toEqual([
      'test-exit',
      'github-check',
      'worker-report'
    ])
    expect(evidence?.signals[0]?.artifacts).toContainEqual({
      kind: 'stderr',
      value: 'assertion failed',
      truncated: false
    })
    expect(pipelineVisitFailureEvidence(task, visit)).toEqual({
      signals: [],
      needsInspection: true
    })
    expect(pipelineVisitFailureEvidence({ ...task, status: 'completed' }, visit)).toBeUndefined()
  })
})
