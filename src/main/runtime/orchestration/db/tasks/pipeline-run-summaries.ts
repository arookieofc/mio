import type { AutomationRunStatus } from '../../../../../shared/automations/history/automation-run'
import {
  summarizePipelineRun,
  type PipelineRunSummary
} from '../../../../../shared/automations/pipeline-run-summary'
import type { OrchestrationDbConnection } from '../orchestration-db'
import { readPipelineApprovalDecision } from './pipeline-run-approvals'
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
  const now = Date.now()
  return new Map(
    rows.map((row) => {
      const id = String(row.run_id)
      const status = statuses.get(id)!
      const summary = summarizePipelineRun(decodePipelineExecutionRow(row), status)
      if (status === 'dispatched' && !summary.decision) {
        summary.decision = readPipelineApprovalDecision(connection, id, now)
      }
      return [id, summary]
    })
  )
}
