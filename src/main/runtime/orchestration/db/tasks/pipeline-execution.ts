import {
  pipelineWorkerFailureStops,
  type PipelineExecution,
  type PipelineGraph,
  type PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import {
  resolvePipelineNodeExecution,
  resolvePipelineNodes,
  type PipelineNodeExecution
} from '../../../../../shared/automations/pipeline-node-execution'
import { runtimePipelineNode } from '../../../../../shared/automations/pipeline-runtime'
import type { TaskRow } from '../orchestration-records'
import type { OrchestrationDb, OrchestrationDbConnection } from '../orchestration-db'
import { PIPELINE_ACTIVITY_SCHEMA_SQL } from './pipeline-activity-store'

export const PIPELINE_EXECUTION_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS automation_pipeline_executions (
    run_id TEXT PRIMARY KEY,
    graph TEXT NOT NULL,
    event_context TEXT NOT NULL,
    visits TEXT NOT NULL,
    stopped TEXT
  );
  CREATE TRIGGER IF NOT EXISTS remove_pipeline_on_run_delete AFTER DELETE ON runs
    BEGIN DELETE FROM automation_pipeline_executions WHERE run_id = OLD.id; END;
  ${PIPELINE_ACTIVITY_SCHEMA_SQL}
`

export function readPipelineExecution(
  db: OrchestrationDbConnection,
  runId: string
): PipelineExecution | undefined {
  const row = db.db
    .prepare('SELECT graph, visits, stopped FROM automation_pipeline_executions WHERE run_id = ?')
    .get(runId)
  if (!row) {
    return undefined
  }
  return decodePipelineExecutionRow(row)
}

export function decodePipelineExecutionRow(row: {
  graph?: unknown
  visits?: unknown
  stopped?: unknown
}): PipelineExecution {
  if (typeof row.graph !== 'string' || typeof row.visits !== 'string') {
    throw new Error('Invalid stored workflow.')
  }
  const graph: PipelineGraph = JSON.parse(row.graph)
  const visits: PipelineVisit[] = JSON.parse(row.visits)
  const resolvedNodes = resolvePipelineNodes(graph)
  return {
    graph,
    visits,
    ...(resolvedNodes ? { resolvedNodes } : {}),
    ...(typeof row.stopped === 'string' ? { stopped: row.stopped } : {})
  }
}

/** Resolve effective execution config for a pipeline task (ready/pending/retried visits follow latest override). */
export function resolvePipelineTaskExecution(
  db: OrchestrationDbConnection,
  task: Pick<TaskRow, 'id' | 'run_id' | 'status'>,
  options?: { latestForRetry?: boolean }
): PipelineNodeExecution | undefined {
  const state = readPipelineExecution(db, task.run_id)
  const visit = state?.visits.find((item) => item.taskId === task.id)
  if (!state || !visit) {
    return undefined
  }
  const node = state.graph.nodes.find((entry) => entry.id === visit.nodeId)
  if (!node || runtimePipelineNode(node)) {
    return undefined
  }
  const live = resolvePipelineNodeExecution(
    state.graph.defaults,
    node,
    state.graph.overrides?.[visit.nodeId]
  )
  if (options?.latestForRetry || task.status === 'ready' || task.status === 'pending') {
    return live ?? visit.execution
  }
  return visit.execution ?? live
}

export function pipelineTaskNode(db: OrchestrationDbConnection, task: TaskRow) {
  const state = readPipelineExecution(db, task.run_id)
  const visit = state?.visits.find((item) => item.taskId === task.id)
  return state?.graph.nodes.find((node) => node.id === visit?.nodeId)
}

export function managedPipelineTask(db: OrchestrationDbConnection, task: TaskRow): boolean {
  return runtimePipelineNode(pipelineTaskNode(db, task))
}

export function pipelineStartRefusal(db: OrchestrationDb, task: TaskRow): string | undefined {
  const state = readPipelineExecution(db, task.run_id)
  const visit = state?.visits.find((item) => item.taskId === task.id)
  if (!state || !visit) {
    return undefined
  }
  if (runtimePipelineNode(state.graph.nodes.find((node) => node.id === visit.nodeId))) {
    return 'This workflow visit is managed by Mio.'
  }
  if (state.stopped) {
    return state.stopped
  }
  const failed = db.listTasks({ runId: task.run_id, status: 'failed' })
  if (
    failed.some((other) =>
      state.visits.some(
        (item) => item.taskId === other.id && pipelineWorkerFailureStops(state, item)
      )
    )
  ) {
    return 'A workflow worker failed. Start a new run to try again.'
  }
  return undefined
}
