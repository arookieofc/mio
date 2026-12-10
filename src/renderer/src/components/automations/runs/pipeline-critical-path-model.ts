import {
  sessionWorkerNeverStarted,
  type OrchestrationSessionWorker
} from '../../../../../shared/orchestration-session-workers'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import type { RunTask } from './PipelineRunTrace'

export type PipelineInterval = { start: number; end: number }

export function pipelineInterval(
  start?: number | null,
  end?: number | null,
  durationMs?: number
): PipelineInterval | undefined {
  const duration =
    durationMs !== undefined && Number.isFinite(durationMs) && durationMs >= 0
      ? durationMs
      : Number.NaN
  const from = start ?? (end ?? Number.NaN) - duration
  const to = end ?? (start ?? Number.NaN) + duration
  return Number.isFinite(from) && Number.isFinite(to) && from <= to
    ? { start: from, end: to }
    : undefined
}

function taskTimestamp(value?: string | null): number | undefined {
  if (!value) {
    return undefined
  }
  // Older taskList responses expose SQLite's UTC timestamps without a zone.
  const timestamp = Date.parse(
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d+)?$/.test(value)
      ? `${value.replace(' ', 'T')}Z`
      : value
  )
  return Number.isFinite(timestamp) ? timestamp : undefined
}

export function pipelineTaskInterval(task?: RunTask) {
  return pipelineInterval(taskTimestamp(task?.created_at), taskTimestamp(task?.completed_at))
}

export function pipelineTestInterval(test: NonNullable<PipelineVisit['test']>) {
  return pipelineInterval(
    Number.isFinite(test.startedAt) ? test.startedAt : undefined,
    Number.isFinite(test.completedAt) ? test.completedAt : undefined,
    test.durationMs
  )
}

export function pipelineWorkerInterval(worker: OrchestrationSessionWorker) {
  return worker.host === 'local' && !sessionWorkerNeverStarted(worker)
    ? pipelineInterval(worker.startedAt, worker.settledAt)
    : undefined
}

type CriticalVisit = {
  es: number
  ef: number
  ls: number
  lf: number
  slack: number
  critical: boolean
}

type CriticalPath =
  | { state: 'known'; durationMs: number; visits: Map<string, CriticalVisit> }
  | { state: 'missing-time' | 'cycle' | 'missing-parent' | 'duplicate-visit' }

type VisitDependencies = Pick<PipelineVisit, 'taskId' | 'parents'>

export function computePipelineCriticalPath(
  visits: readonly VisitDependencies[],
  durations: ReadonlyMap<string, number>
): CriticalPath {
  const successors = new Map<string, string[]>(visits.map(({ taskId }) => [taskId, []]))
  if (successors.size !== visits.length) {
    return { state: 'duplicate-visit' }
  }
  const remaining = new Map<string, number>()
  const order: string[] = []
  for (const { taskId, parents } of visits) {
    const uniqueParents = new Set(parents)
    for (const parent of uniqueParents) {
      const children = successors.get(parent)
      if (!children) {
        return { state: 'missing-parent' }
      }
      children.push(taskId)
    }
    remaining.set(taskId, uniqueParents.size)
    if (!uniqueParents.size) {
      order.push(taskId)
    }
  }
  const earliest = new Map(order.map((id) => [id, 0]))
  const computed = new Map<string, CriticalVisit>()
  let durationMs = 0
  let missingTime = false
  for (const id of order) {
    const duration = durations.get(id)
    const known = duration !== undefined && Number.isFinite(duration) && duration >= 0
    missingTime ||= !known
    const es = earliest.get(id)!
    const ef = es + (known ? duration : 0)
    durationMs = Math.max(durationMs, ef)
    computed.set(id, { es, ef, ls: 0, lf: 0, slack: 0, critical: false })
    for (const child of successors.get(id)!) {
      earliest.set(child, Math.max(earliest.get(child) ?? 0, ef))
      const count = remaining.get(child)! - 1
      remaining.set(child, count)
      if (count === 0) {
        order.push(child)
      }
    }
  }
  if (order.length !== visits.length) {
    return { state: 'cycle' }
  }
  if (missingTime || !visits.length || !Number.isFinite(durationMs)) {
    return { state: 'missing-time' }
  }
  const tolerance = Math.max(1e-6, durationMs * Number.EPSILON * visits.length)
  for (const id of order.toReversed()) {
    const visit = computed.get(id)!
    const children = successors.get(id)!
    visit.lf = children.length
      ? Math.min(...children.map((child) => computed.get(child)!.ls))
      : durationMs
    visit.ls = visit.lf - durations.get(id)!
    const slack = visit.ls - visit.es
    visit.critical = Math.abs(slack) <= tolerance
    visit.slack = visit.critical ? 0 : slack
  }
  return { state: 'known', durationMs, visits: computed }
}

export type PipelineTimelineSpan = {
  id: string
  visit: PipelineVisit
  kind: 'visit' | 'test' | 'worker'
  interval?: PipelineInterval
  missing?: 'clock' | 'time'
  agent?: string | null
}

export function projectPipelineTimeline(
  visits: readonly PipelineVisit[],
  tasks: readonly RunTask[],
  workers: readonly OrchestrationSessionWorker[]
) {
  const tasksById = new Map(tasks.map((task) => [task.id, task]))
  const workersByTask = new Map<string, OrchestrationSessionWorker[]>()
  for (const worker of workers) {
    const matches = workersByTask.get(worker.taskId) ?? []
    matches.push(worker)
    workersByTask.set(worker.taskId, matches)
  }
  const durations = new Map<string, number>()
  const spans = new Map<string, PipelineTimelineSpan>()
  let start = Infinity
  let end = -Infinity
  const add = (span: PipelineTimelineSpan) => {
    if (spans.has(span.id)) {
      return
    }
    spans.set(span.id, span)
    if (span.interval) {
      start = Math.min(start, span.interval.start)
      end = Math.max(end, span.interval.end)
    }
  }
  for (const visit of visits) {
    const task = tasksById.get(visit.taskId)
    const interval = pipelineTaskInterval(task)
    add({
      id: `visit:${visit.taskId}`,
      visit,
      kind: 'visit',
      interval,
      missing: interval ? undefined : 'time'
    })
    if (interval) {
      durations.set(visit.taskId, interval.end - interval.start)
    } else if (visit.test) {
      const test = pipelineTestInterval(visit.test)
      if (test) {
        add({ id: `test:${visit.taskId}`, visit, kind: 'test', interval: test })
      }
    }
    for (const worker of workersByTask.get(visit.taskId) ?? []) {
      if (sessionWorkerNeverStarted(worker)) {
        continue
      }
      const observed = pipelineWorkerInterval(worker)
      add({
        id: `worker:${worker.dispatchId}`,
        visit,
        kind: 'worker',
        interval: observed,
        missing: observed ? undefined : worker.host === 'remote' ? 'clock' : 'time',
        agent: worker.agent
      })
    }
  }
  return {
    spans: [...spans.values()],
    window: pipelineInterval(start, end),
    criticalPath: computePipelineCriticalPath(visits, durations)
  }
}
