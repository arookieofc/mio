import type {
  PipelineExecution,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type { TaskRow } from '../orchestration-records'
import type { OrchestrationDb, OrchestrationDbConnection } from '../orchestration-db'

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
  if (typeof row.graph !== 'string' || typeof row.visits !== 'string') {
    throw new Error('Invalid stored workflow.')
  }
  return {
    graph: JSON.parse(row.graph),
    visits: JSON.parse(row.visits),
    ...(typeof row.stopped === 'string' ? { stopped: row.stopped } : {})
  }
}

export function pipelineStartRefusal(db: OrchestrationDb, task: TaskRow): string | undefined {
  const row = db.db
    .prepare('SELECT visits, stopped FROM automation_pipeline_executions WHERE run_id = ?')
    .get(task.run_id)
  if (!row || typeof row.visits !== 'string') {
    return undefined
  }
  const visits: PipelineVisit[] = JSON.parse(row.visits)
  if (!visits.some((visit) => visit.taskId === task.id)) {
    return undefined
  }
  if (typeof row.stopped === 'string') {
    return row.stopped
  }
  const failed = db.listTasks({ runId: task.run_id, status: 'failed' })
  if (failed.some((other) => visits.some((visit) => visit.taskId === other.id))) {
    return 'A workflow worker failed. Start a new run to try again.'
  }
  return undefined
}
