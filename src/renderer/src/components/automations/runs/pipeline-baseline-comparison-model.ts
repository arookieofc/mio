import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { RunTask } from './PipelineRunTrace'
import { pipelineTaskInterval } from './pipeline-critical-path-model'

export type PipelineBaselineStage = {
  nodeId: string
  nodeName: string
  /** Completed visits grouped by node; a loop's rounds are told apart by round. */
  rounds: { taskId: string; round: number; durationMs: number }[]
  durationMs: number
}

export type PipelineBaselineComparison = {
  state: 'known'
  stages: {
    nodeId: string
    nodeName: string
    currentMs: number
    previousMs: number
    deltaMs: number
    previousRounds?: number
    currentRounds?: number
  }[]
  onlyCurrent: string[]
  onlyPrevious: string[]
}

function stageDurations(
  pipeline: PipelineExecution,
  tasks: readonly RunTask[]
): Map<string, PipelineBaselineStage> {
  const tasksById = new Map(tasks.map((task) => [task.id, task]))
  const stages = new Map<string, PipelineBaselineStage>()
  for (const visit of pipeline.visits) {
    const interval = pipelineTaskInterval(tasksById.get(visit.taskId))
    if (!interval) {
      continue
    }
    const durationMs = interval.end - interval.start
    const stage = stages.get(visit.nodeId) ?? {
      nodeId: visit.nodeId,
      nodeName: pipeline.graph.nodes.find((node) => node.id === visit.nodeId)?.name ?? visit.nodeId,
      rounds: [],
      durationMs: 0
    }
    stage.rounds.push({ taskId: visit.taskId, round: visit.round, durationMs })
    stage.durationMs += durationMs
    stages.set(visit.nodeId, stage)
  }
  return stages
}

/**
 * Compares only frames both runs recorded a complete task interval for. The previous run must be
 * completed and earlier than the current one; nothing here estimates unobserved stages.
 */
export function comparePipelineBaseline({
  current,
  currentTasks,
  previous
}: {
  current: PipelineExecution
  currentTasks: readonly RunTask[]
  previous: { pipeline: PipelineExecution; tasks: readonly RunTask[] } | undefined
}): PipelineBaselineComparison | undefined {
  if (!previous) {
    return undefined
  }
  const before = stageDurations(previous.pipeline, previous.tasks)
  const after = stageDurations(current, currentTasks)
  if (!before.size || !after.size) {
    return undefined
  }
  const shared = [...after.values()].filter((stage) => before.has(stage.nodeId))
  if (!shared.length) {
    return undefined
  }
  return {
    state: 'known',
    stages: shared.map((stage) => {
      const prior = before.get(stage.nodeId)!
      return {
        nodeId: stage.nodeId,
        nodeName: stage.nodeName,
        currentMs: stage.durationMs,
        previousMs: prior.durationMs,
        deltaMs: stage.durationMs - prior.durationMs,
        currentRounds: stage.rounds.length,
        previousRounds: prior.rounds.length
      }
    }),
    onlyCurrent: [...after.keys()].filter((nodeId) => !before.has(nodeId)),
    onlyPrevious: [...before.keys()].filter((nodeId) => !after.has(nodeId))
  }
}

/** Completed run whose stage frames can be read for the same automation, newest first. */
export function previousCompletedRun<T extends { status: string; orchestrationRunId?: string }>(
  runs: readonly T[],
  current: T
): T | undefined {
  const index = runs.findIndex(
    (run) => run === current || run.orchestrationRunId === current.orchestrationRunId
  )
  const ordered = index !== -1 ? runs.slice(index + 1) : runs
  return ordered.find(
    (run) =>
      run.status === 'completed' &&
      Boolean(run.orchestrationRunId) &&
      run.orchestrationRunId !== current.orchestrationRunId
  )
}
