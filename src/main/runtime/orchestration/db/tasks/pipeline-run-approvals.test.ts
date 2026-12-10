import { expect, it } from 'vitest'
import { formatMioSessionAddress } from '../../../../../shared/agent-session/identity/mio-session-address'
import { testMioSessionId } from '../../../../../shared/agent-session/identity/mio-session-address-test-fixture'
import {
  closedApproval,
  type WorkerApprovalPayload
} from '../../../../../shared/orchestration/approvals/worker-approval-payload'
import { approvalReportId } from '../../workers/approvals/worker-approval-report-payload'
import { OrchestrationDb } from '../orchestration-db'
import { createPipelineTasks } from '../pipeline-writer/pipeline-mutations'
import { readPipelineExecution } from './pipeline-execution'
import { readPipelineRunSummaries } from './pipeline-run-summaries'

it('projects only authenticated, still-open approvals for the workflow run being listed', () => {
  const db = new OrchestrationDb(':memory:')
  try {
    const runId = 'run_aaaaaaaaaaaa'
    const owner = testMioSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a01')
    const handle = formatMioSessionAddress(testMioSessionId('75cfe4d4-2888-48af-af6c-f63aeac8cb01'))
    createPipelineTasks(
      db,
      runId,
      owner,
      'Verify',
      { nodes: [{ id: 'verify', prompt: 'Verify' }] },
      ''
    )
    const taskId = readPipelineExecution(db, runId)!.visits[0]!.taskId
    const dispatch = db.createDispatchContext({
      taskId,
      assigneeHandle: handle,
      creator: { kind: 'session', mioSessionId: owner },
      maxDepth: 1
    })
    const body: WorkerApprovalPayload = {
      v: 1,
      worker: { handle, taskId, dispatchId: dispatch.id },
      approvalId: 'ask',
      state: 'open',
      allowedActions: ['allow', 'deny'],
      summary: { title: 'Run tests', detail: null, reason: null }
    }
    const record = (id: string | undefined, approval: WorkerApprovalPayload) => {
      db.insertMessage({
        id,
        from: handle,
        senderDispatchId: dispatch.id,
        to: `run:${runId}`,
        subject: 'Permission request',
        type: 'escalation',
        payload: JSON.stringify({ approval }),
        runId
      })
    }
    const decision = () =>
      readPipelineRunSummaries(db, [{ id: runId, status: 'dispatched' }]).get(runId)?.decision
    record(undefined, body)
    expect(decision()).toBeUndefined()
    record(approvalReportId(dispatch.id, body.approvalId, 'open'), body)
    expect(decision()).toMatchObject({ kind: 'approval', taskId })
    record(
      approvalReportId(dispatch.id, body.approvalId, 'closed'),
      closedApproval(body, {
        by: 'person',
        decision: 'deny',
        reason: null,
        reasonDelivered: false
      })
    )
    expect(decision()).toBeUndefined()
  } finally {
    db.close()
  }
})
