import {
  pipelineWorkerFailureStops,
  type PipelineExecution
} from '../../../../../shared/automations/automation-pipeline'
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
  return {
    graph: JSON.parse(row.graph),
    visits: JSON.parse(row.visits),
    ...(typeof row.stopped === 'string' ? { stopped: row.stopped } : {})
  }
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
