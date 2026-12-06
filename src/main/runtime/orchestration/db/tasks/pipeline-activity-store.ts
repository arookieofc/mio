import type {
  PipelineActivity,
  PipelineActivityFact,
  PipelineActivityPage
} from '../../../../../shared/automations/pipeline-activity'
import type { OrchestrationDbConnection } from '../orchestration-db'

const PAGE_SIZE = 24

export const PIPELINE_ACTIVITY_SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS automation_pipeline_activity (
    sequence INTEGER PRIMARY KEY AUTOINCREMENT,
    run_id TEXT NOT NULL,
    task_id TEXT NOT NULL,
    at INTEGER NOT NULL,
    fact TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS automation_pipeline_activity_run
    ON automation_pipeline_activity (run_id, sequence DESC);
  CREATE TRIGGER IF NOT EXISTS remove_pipeline_activity_on_delete
    AFTER DELETE ON automation_pipeline_executions
    BEGIN DELETE FROM automation_pipeline_activity WHERE run_id = OLD.run_id; END;
  CREATE TRIGGER IF NOT EXISTS record_pipeline_task_activity
    AFTER UPDATE OF status ON tasks
    WHEN NEW.status <> OLD.status AND NEW.status IN ('dispatched', 'blocked', 'completed', 'failed')
      AND EXISTS (SELECT 1 FROM automation_pipeline_executions AS p, json_each(p.visits) AS v
        WHERE p.run_id = NEW.run_id AND json_extract(v.value, '$.taskId') = NEW.id
          AND NOT (NEW.status = 'completed' AND OLD.status = 'ready' AND EXISTS (
            SELECT 1 FROM json_each(p.graph, '$.nodes') AS n
            WHERE json_extract(n.value, '$.id') = json_extract(v.value, '$.nodeId')
              AND (json_type(n.value, '$.testGate') = 'object'
                OR json_extract(n.value, '$.githubGate.automatic') IS 1))))
    BEGIN
      INSERT INTO automation_pipeline_activity (run_id, task_id, at, fact) VALUES (
        NEW.run_id, NEW.id, CAST(round(unixepoch('now', 'subsec') * 1000) AS INTEGER),
        json_object('kind', 'task', 'status', NEW.status,
          'detail', CASE WHEN NEW.status IN ('blocked', 'failed') AND NEW.result IS NOT NULL
            THEN substr(NEW.result, 1, 300) END,
          'dispatchId', CASE WHEN EXISTS (SELECT 1 FROM remote_placements WHERE task_id = NEW.id)
            THEN (SELECT dispatch_id FROM remote_placements WHERE task_id = NEW.id AND state = 'accepted')
            ELSE (SELECT d.id FROM dispatch_contexts AS d
              WHERE d.task_id = NEW.id ORDER BY d.rowid DESC LIMIT 1) END));
    END;
`

export function appendPipelineActivity(
  connection: OrchestrationDbConnection,
  runId: string,
  taskId: string,
  at: number,
  fact: PipelineActivityFact
): void {
  connection.db
    .prepare(`INSERT INTO automation_pipeline_activity (run_id, task_id, at, fact)
    VALUES (?, ?, ?, ?)`)
    .run(runId, taskId, at, JSON.stringify(fact))
}

export function readPipelineActivity(
  connection: OrchestrationDbConnection,
  args: {
    runId: string
    before?: number
  }
): PipelineActivityPage {
  const rows = connection.db
    .prepare(`SELECT sequence, task_id, at, fact FROM automation_pipeline_activity
    WHERE run_id = ? AND sequence < ? ORDER BY sequence DESC LIMIT ?`)
    .all(args.runId, args.before ?? Number.MAX_SAFE_INTEGER, PAGE_SIZE + 1)
  const events: PipelineActivity[] = rows.slice(0, PAGE_SIZE).map((row) => ({
    ...JSON.parse(String(row.fact)),
    sequence: Number(row.sequence),
    at: Number(row.at),
    taskId: String(row.task_id)
  }))
  return { events, before: rows.length > PAGE_SIZE ? (events.at(-1)?.sequence ?? null) : null }
}
