import type { OrchestrationDb } from '../../../../../orchestration/db/orchestration-db'
import type { TaskRow } from '../../../../../orchestration/db/orchestration-records'
import { resolvePipelineTaskExecution } from '../../../../../orchestration/db/tasks/pipeline-execution'

/**
 * Apply resolved pipeline visit execution (`agent`, `model`, `effort`) to worker-start when
 * launching a pipeline visit task without `--terminal`. Never attaches `--effort` without `--model`,
 * and lets explicit caller flags win while ensuring retries pick up latest mid-run overrides.
 */
export function withPipelineVisitLaunchDefaults<
  T extends {
    terminal?: string
    retryOf?: string
    agent?: string
    model?: string
    effort?: string
  }
>(db: OrchestrationDb, existingTask: TaskRow | undefined, params: T): T {
  if (!existingTask || params.terminal) {
    return params
  }
  const execution = resolvePipelineTaskExecution(db, existingTask, {
    latestForRetry: Boolean(params.retryOf)
  })
  if (!execution) {
    return params
  }
  const callerSpecifiedPrefs = params.model !== undefined || params.effort !== undefined
  if (params.agent === undefined) {
    return {
      ...params,
      agent: execution.agent,
      ...(!callerSpecifiedPrefs && execution.model !== undefined
        ? {
            model: execution.model,
            ...(execution.effort !== undefined ? { effort: execution.effort } : {})
          }
        : {})
    }
  }
  if (params.agent === execution.agent && !callerSpecifiedPrefs && execution.model !== undefined) {
    return {
      ...params,
      model: execution.model,
      ...(execution.effort !== undefined ? { effort: execution.effort } : {})
    }
  }
  return params
}
