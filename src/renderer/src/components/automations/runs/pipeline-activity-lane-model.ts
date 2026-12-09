import type { PipelineActivity } from '../../../../../shared/automations/pipeline-activity'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'

export type PipelineActivityKind = 'spawn' | 'handoff' | 'tool' | 'approval' | 'route' | 'status'

export type PipelineActivityLane = {
  /** Deterministic index in first-appearance order, so the rail stays stable across pages. */
  index: number
  key: string
  label: string
}

export type PipelineActivityRow = {
  event: PipelineActivity
  kind: PipelineActivityKind
  laneIndex: number
}

export type PipelineActivityLaneModel = {
  lanes: PipelineActivityLane[]
  rows: PipelineActivityRow[]
  counts: Record<PipelineActivityKind, number>
}

/** Why: an event's worker identity is its dispatch, else the task it names; nothing else is stable. */
function laneKeyOf(event: PipelineActivity): string {
  return event.kind === 'task' && event.dispatchId
    ? `dispatch:${event.dispatchId}`
    : `task:${event.taskId}`
}

export function classifyPipelineActivity(
  event: PipelineActivity,
  visit?: PipelineVisit
): PipelineActivityKind {
  if (event.kind === 'task') {
    return event.status === 'dispatched' ? 'spawn' : 'status'
  }
  if (event.kind === 'test-started') {
    return 'tool'
  }
  if (event.action === 'wait' || event.action === 'stop') {
    return 'approval'
  }
  if (event.test || event.github) {
    return 'tool'
  }
  if (event.action === 'retry') {
    return 'handoff'
  }
  if (event.next?.length) {
    return 'route'
  }
  if (visit?.hold) {
    return 'approval'
  }
  return 'route'
}

export function buildPipelineActivityLaneModel({
  events,
  visits,
  nodeNames
}: {
  events: readonly PipelineActivity[]
  visits: readonly PipelineVisit[]
  nodeNames?: ReadonlyMap<string, string>
}): PipelineActivityLaneModel {
  const visitByTask = new Map(visits.map((visit) => [visit.taskId, visit]))
  const lanesByKey = new Map<string, PipelineActivityLane>()
  const counts: Record<PipelineActivityKind, number> = {
    spawn: 0,
    handoff: 0,
    tool: 0,
    approval: 0,
    route: 0,
    status: 0
  }
  const rows = events.map((event): PipelineActivityRow => {
    const visit = visitByTask.get(event.taskId)
    const key = laneKeyOf(event)
    let lane = lanesByKey.get(key)
    if (!lane) {
      lane = {
        index: lanesByKey.size,
        key,
        label: (visit && nodeNames?.get(visit.nodeId)) ?? visit?.nodeId ?? event.taskId
      }
      lanesByKey.set(key, lane)
    }
    const kind = classifyPipelineActivity(event, visit)
    counts[kind] += 1
    return { event, kind, laneIndex: lane.index }
  })
  return { lanes: [...lanesByKey.values()], rows, counts }
}

/** What the lane marker means: parallel dependency arrows, a join of several visits, or an entry. */
export function pipelineActivityLaneRail(
  visit: PipelineVisit | undefined
): 'branch' | 'merge' | 'start' {
  if ((visit?.parents.length ?? 0) > 1) {
    return 'merge'
  }
  return visit?.parents.length ? 'branch' : 'start'
}
