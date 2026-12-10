import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RunTask } from './PipelineRunTrace'
import {
  pipelineTaskInterval,
  pipelineTestInterval,
  pipelineWorkerInterval,
  type PipelineInterval
} from './pipeline-critical-path-model'

export type PipelineTimingEntry = {
  id: string
  kind: 'visit' | 'test' | 'worker'
  label: string
  interval: PipelineInterval
  visit: PipelineVisit
  agent?: string | null
}

export type PipelineTimingProjection = {
  window?: PipelineInterval
  entries: readonly PipelineTimingEntry[]
}

export type PipelineTimingSnapshot = {
  at: number
  window: PipelineInterval
  entries: PipelineTimingEntry[]
}

const EMPTY_WINDOW: PipelineInterval = { start: 0, end: 0 }

/**
 * Projects only recorded intervals. A visit is running from its task's first created_at to its
 * completed_at; a worker from its Dispatch start to its observed settle. `at` clamps to the window.
 */
export function projectPipelineTiming(
  visits: readonly PipelineVisit[],
  tasks: readonly RunTask[],
  workers: readonly OrchestrationSessionWorker[] = [],
  nodeNames?: ReadonlyMap<string, string>
): PipelineTimingProjection {
  const tasksById = new Map(tasks.map((task) => [task.id, task]))
  const entries: PipelineTimingEntry[] = []
  for (const visit of visits) {
    const task = tasksById.get(visit.taskId)
    const interval = pipelineTaskInterval(task)
    const label = nodeNames?.get(visit.nodeId) ?? visit.nodeId
    if (interval) {
      entries.push({
        id: `visit:${visit.taskId}`,
        kind: 'visit',
        label,
        interval,
        visit
      })
    }
    const test = visit.test && pipelineTestInterval(visit.test)
    if (test) {
      entries.push({
        id: `test:${visit.taskId}`,
        kind: 'test',
        label,
        interval: test,
        visit
      })
    }
  }
  for (const worker of workers) {
    const interval = pipelineWorkerInterval(worker)
    const visit = visits.find((candidate) => candidate.taskId === worker.taskId)
    if (!interval || !visit) {
      continue
    }
    const agent = worker.agent ?? undefined
    entries.push({
      id: `worker:${worker.dispatchId}`,
      kind: 'worker',
      label: nodeNames?.get(visit.nodeId) ?? visit.nodeId,
      interval,
      visit,
      ...(agent ? { agent } : {})
    })
  }
  return { window: entries.length ? timingWindow(entries) : undefined, entries }
}

function timingWindow(entries: readonly PipelineTimingEntry[]): PipelineInterval {
  const starts = entries.map(({ interval }) => interval.start)
  const ends = entries.map(({ interval }) => interval.end)
  return { start: Math.min(...starts), end: Math.max(...ends) }
}

/** Visits and workers observed at `at`; an interval includes both endpoints. */
export function pipelineTimingAt(
  projection: PipelineTimingProjection,
  at: number
): PipelineTimingSnapshot {
  const window = projection.window
  if (!window) {
    return { at: 0, window: EMPTY_WINDOW, entries: [] }
  }
  const bounded = Math.min(
    window.end,
    Math.max(window.start, Number.isFinite(at) ? at : window.start)
  )
  return {
    at: bounded,
    window,
    entries: projection.entries.filter(
      ({ interval }) => interval.start <= bounded && interval.end >= bounded
    )
  }
}

/** The state at a 0–1 scrubber position; the range input stays integer-safe for assistive tech. */
export function pipelineTimingAtFraction(
  projection: PipelineTimingProjection,
  fraction: number
): PipelineTimingSnapshot {
  const window = projection.window
  if (!window) {
    return { at: 0, window: EMPTY_WINDOW, entries: [] }
  }
  const span = window.end - window.start
  return pipelineTimingAt(projection, window.start + span * Math.min(1, Math.max(0, fraction)))
}

export function pipelineTimingFraction(projection: PipelineTimingProjection, at: number): number {
  const window = projection.window
  if (!window) {
    return 0
  }
  const span = window.end - window.start
  return span > 0 ? Math.min(1, Math.max(0, (at - window.start) / span)) : 0
}
