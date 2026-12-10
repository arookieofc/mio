import { workerApprovalLapsesAt } from '../../../../../shared/orchestration/approvals/worker-approval-payload'
import type { PipelineRunSummary } from '../../../../../shared/automations/pipeline-run-summary'
import { readApprovalReport } from '../../workers/approvals/worker-approval-report-payload'
import type { OrchestrationDbConnection } from '../orchestration-db'

/** For a Run already selected by the authorized history query. The agent cannot forge a stop report. */
export function readPipelineApprovalDecision(
  connection: OrchestrationDbConnection,
  runId: string,
  now: number
): PipelineRunSummary['decision'] {
  const rows = connection.db
    .prepare(`
    WITH reports AS (
      SELECT m.id, m.payload, m.sequence,
        json_extract(m.payload, '$.approval.approvalId') AS approval_id,
        json_extract(m.payload, '$.approval.worker.dispatchId') AS dispatch_id
      FROM messages m INDEXED BY idx_messages_stop_reports
      WHERE m.run_id = ? AND m.to_handle = ? AND m.id LIKE 'msg\\_stop\\_%' ESCAPE '\\'
        AND json_valid(m.payload) AND json_type(m.payload, '$.approval') = 'object'
    ), newest AS (
      SELECT MAX(sequence) AS sequence
      FROM reports GROUP BY dispatch_id, approval_id
    )
    SELECT r.id, r.payload,
      COALESCE(d.task_id, rd.task_id) AS task_id, t.task_title
    FROM reports r JOIN newest n ON n.sequence = r.sequence
    LEFT JOIN dispatch_contexts d ON d.id = r.dispatch_id AND d.run_id = ?
    LEFT JOIN remote_dispatches rd ON rd.dispatch_id = r.dispatch_id AND rd.run_id = ?
    JOIN tasks t ON t.id = COALESCE(d.task_id, rd.task_id)
    WHERE json_extract(r.payload, '$.approval.state') = 'open'
      AND (d.status IN ('pending', 'dispatched')
        OR (rd.status IN ('pending', 'dispatched') AND rd.task_settled_here = 0))
    ORDER BY r.sequence
  `)
    .all(runId, `run:${runId}`, runId, runId)
  for (const row of rows) {
    const approval = readApprovalReport({ id: String(row.id), payload: String(row.payload) })
    if (
      !approval ||
      approval.worker.taskId !== row.task_id ||
      workerApprovalLapsesAt(approval) <= now
    ) {
      continue
    }
    const expiresAt = workerApprovalLapsesAt(approval)
    return {
      kind: 'approval',
      taskId: approval.worker.taskId,
      node: typeof row.task_title === 'string' ? row.task_title : undefined,
      expiresAt: Number.isFinite(expiresAt) ? expiresAt : undefined
    }
  }
  return undefined
}
