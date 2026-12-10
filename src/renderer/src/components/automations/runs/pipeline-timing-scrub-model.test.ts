import { describe, expect, it } from 'vitest'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RunTask } from './PipelineRunTrace'
import {
  pipelineTimingAt,
  pipelineTimingAtFraction,
  pipelineTimingFraction,
  projectPipelineTiming
} from './pipeline-timing-scrub-model'

const visits: PipelineVisit[] = [
  { taskId: 'a', nodeId: 'build', round: 1, parents: [] },
  { taskId: 'b', nodeId: 'verify', round: 1, parents: ['a'] }
]

const tasks: RunTask[] = [
  {
    id: 'a',
    task_title: 'Build',
    status: 'completed',
    deps: '[]',
    created_at: '2026-12-05T10:00:00.000Z',
    completed_at: '2026-12-05T10:00:10.000Z'
  },
  {
    id: 'b',
    task_title: 'Verify',
    status: 'completed',
    deps: '["a"]',
    created_at: '2026-12-05T10:00:10.000Z',
    completed_at: '2026-12-05T10:00:20.000Z'
  }
]

const workers: OrchestrationSessionWorker[] = [
  {
    dispatchId: 'dispatch-b',
    taskId: 'b',
    runId: 'run',
    title: 'Verify',
    agent: 'codex',
    state: 'completed',
    liveness: 'exited',
    host: 'local',
    worktreeId: null,
    paneKey: null,
    chatSessionId: null,
    startedAt: Date.UTC(2026, 11, 5, 10, 0, 12),
    settledAt: Date.UTC(2026, 11, 5, 10, 0, 18)
  }
]

const second = 1_000
const start = Date.UTC(2026, 11, 5, 10)

describe('projectPipelineTiming', () => {
  it('projects only recorded visit, test and worker intervals', () => {
    const projection = projectPipelineTiming(
      [
        ...visits,
        {
          taskId: 'c',
          nodeId: 'docs',
          round: 1,
          parents: [],
          test: {
            command: 'pnpm test',
            exitCode: 0,
            timedOut: false,
            durationMs: 5_000,
            stdout: '',
            stderr: '',
            stdoutTruncated: false,
            stderrTruncated: false,
            error: null,
            startedAt: start + 25_000,
            completedAt: start + 30_000
          }
        }
      ],
      tasks,
      workers
    )
    expect(projection.entries.map(({ id }) => id)).toEqual([
      'visit:a',
      'visit:b',
      'test:c',
      'worker:dispatch-b'
    ])
    expect(projection.window).toEqual({ start, end: start + 30_000 })

    const withMissing = projectPipelineTiming(visits, [
      tasks[0],
      { ...tasks[1], completed_at: null }
    ])
    expect(withMissing.entries).toEqual([expect.objectContaining({ id: 'visit:a', kind: 'visit' })])
  })
})

describe('pipelineTimingAt', () => {
  const projection = projectPipelineTiming(visits, tasks, workers)

  it('includes both endpoints and concurrent worker intervals', () => {
    const handoff = pipelineTimingAt(projection, start + 10 * second)
    expect(handoff.entries.map(({ id }) => id)).toEqual(['visit:a', 'visit:b'])
    const inside = pipelineTimingAt(projection, start + 11 * second)
    expect(inside.entries.map(({ id }) => id)).toEqual(['visit:b'])
    const worker = pipelineTimingAt(projection, start + 12 * second)
    expect(worker.entries.map(({ id }) => id)).toEqual(['visit:b', 'worker:dispatch-b'])
  })

  it('clamps to the observed window and returns no entries outside it', () => {
    const before = pipelineTimingAt(projection, start - second)
    expect(before.at).toBe(start)
    expect(before.entries.map(({ id }) => id)).toEqual(['visit:a'])
    const after = pipelineTimingAt(projection, start + 30 * second)
    expect(after.at).toBe(start + 20_000)
    expect(after.entries.map(({ id }) => id)).toEqual(['visit:b'])
  })
})

describe('pipelineTimingAtFraction', () => {
  const projection = projectPipelineTiming(visits, tasks)

  it('maps fractions onto the window and clamps invalid positions', () => {
    expect(pipelineTimingAtFraction(projection, 0.5).at).toBe(start + 10_000)
    expect(pipelineTimingAtFraction(projection, -2).at).toBe(start)
    expect(pipelineTimingAtFraction(projection, 2).at).toBe(start + 20_000)
    expect(pipelineTimingFraction(projection, start + 5_000)).toBe(0.25)
    expect(pipelineTimingFraction(projection, start + 30_000)).toBe(1)
  })

  it('reports an empty projection without synthesizing a span', () => {
    const empty = projectPipelineTiming([], [])
    expect(empty).toEqual({ window: undefined, entries: [] })
    expect(pipelineTimingAt(empty, 5)).toEqual({
      at: 0,
      window: { start: 0, end: 0 },
      entries: []
    })
    expect(pipelineTimingAtFraction(empty, 1)).toEqual({
      at: 0,
      window: { start: 0, end: 0 },
      entries: []
    })
  })
})
