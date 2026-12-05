import type { AutomationRunStatus } from '../../../../../shared/automations/history/automation-run'
import {
  summarizePipelineRun,
  type PipelineRunSummary
} from '../../../../../shared/automations/pipeline-run-summary'
import type { OrchestrationDbConnection } from '../orchestration-db'
import { decodePipelineExecutionRow } from './pipeline-execution'

export type PipelineRunSummaryRead = readonly { id: string; status: AutomationRunStatus }[]

export function readPipelineRunSummaries(
  connection: OrchestrationDbConnection,
  runs: PipelineRunSummaryRead
): Map<string, PipelineRunSummary> {
  const statuses = new Map(runs.map((run) => [run.id, run.status]))
  const rows = connection.db
    .prepare(`
    SELECT run_id, graph, visits, stopped FROM automation_pipeline_executions
    WHERE run_id IN (SELECT value FROM json_each(?))
  `)
    .all(JSON.stringify([...statuses.keys()]))
  return new Map(
    rows.map((row) => {
      const id = String(row.run_id)
      return [id, summarizePipelineRun(decodePipelineExecutionRow(row), statuses.get(id)!)]
    })
  )
}
