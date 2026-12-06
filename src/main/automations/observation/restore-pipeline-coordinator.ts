import type { MioRuntimeService } from '../../runtime/mio-runtime'
import { runtimePipelineNode } from '../../../shared/automations/pipeline-runtime'
import { pipelineWorkerFailureStops } from '../../../shared/automations/automation-pipeline'
import { readPipelineExecution } from '../../runtime/orchestration/db/tasks/pipeline-execution'
import type { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { botMessageBody, requireStructuredHost } from '../../bots/bot-chat-session'
import { sendAgentTurn } from '../../runtime/orchestration/turn-delivery/send-agent-turn'
import { mintAgentSessionOperationId } from '../../runtime/orchestration/mailbox/structured-pointer/structured-pointer-operation-id'

export function pendingCoordinatorVisits(db: OrchestrationDb, runId: string): string[] {
  const state = readPipelineExecution(db, runId)
  if (!state || state.stopped) {
    return []
  }
  const tasks = new Map(db.listTasks({ runId }).map((task) => [task.id, task.status]))
  if (
    state.visits.some(
      (visit) => tasks.get(visit.taskId) === 'failed' && pipelineWorkerFailureStops(state, visit)
    )
  ) {
    return []
  }
  const managed = new Set(state.graph.nodes.filter(runtimePipelineNode).map((node) => node.id))
  return state.visits
    .filter((visit) => {
      if (managed.has(visit.nodeId)) {
        return false
      }
      const status = tasks.get(visit.taskId)
      return (
        status === 'ready' ||
        (status === 'completed' &&
          (!visit.hold || visit.awaitingGitHubChecks) &&
          !visit.next &&
          state.graph.edges.some((edge) => edge.from === visit.nodeId))
      )
    })
    .map((visit) => visit.taskId)
}

// Mail wakes a coordinator on new reports. A crash after it read the mail can leave no further wake.
export async function restorePipelineCoordinator(
  runtime: MioRuntimeService,
  runId: string,
  sessionId: string,
  signal: AbortSignal,
  reason: 'restart' | 'automatic-step' = 'restart'
) {
  const db = runtime.getOrchestrationDb()
  if (!pendingCoordinatorVisits(db, runId).length) {
    return
  }
  const host = await requireStructuredHost(runtime)
  signal.throwIfAborted()
  const pending = pendingCoordinatorVisits(db, runId)
  if (!pending.length || db.getRun(runId)?.coordinator_mio_session_id !== sessionId) {
    return
  }
  const sent = await sendAgentTurn({
    kind: 'structured-session',
    host,
    sessionId,
    callerKey: `automation-pipeline:${runId}`,
    turn: {
      delivery: 'queue',
      operationId: mintAgentSessionOperationId(Date.now()),
      expectedRuntimeFence: host.deps.store.requireWritableRecord(sessionId).lease.runtimeFence,
      body: botMessageBody(
        `Mio ${reason === 'restart' ? 'restored' : 'advanced'} workflow ${runId}. Read orchestration task-list --run ${runId} --graph --brief --json. These visits need dispatch or routing: ${pending.join(', ')}. Use each visit's resolved execution settings (agent, optional model and effort), and continue from the saved state, respecting holds and the user's latest instructions.`
      ),
      beforeRun: () => signal.throwIfAborted()
    }
  })
  if (
    sent.kind === 'refused' ||
    (sent.kind === 'sent' && sent.submission?.dispatchState === 'rejected')
  ) {
    throw new Error('The workflow coordinator could not resume its saved visits.')
  }
}
