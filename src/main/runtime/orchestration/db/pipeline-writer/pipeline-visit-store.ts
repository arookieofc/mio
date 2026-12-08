import { isDeepStrictEqual } from 'node:util'
import type { PipelineRoute } from './pipeline-writer-protocol'
import {
  pipelineWorkerCanRetry,
  type PipelineExecution,
  type PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import { resolvePipelineNodeExecution } from '../../../../../shared/automations/pipeline-node-execution'
import { runtimePipelineNode } from '../../../../../shared/automations/pipeline-runtime'
import type { OrchestrationDb } from '../orchestration-db'
import { recordPipelineRouteActivity } from './pipeline-route-activity'

export type PipelineWriteStore = Pick<
  OrchestrationDb,
  | 'db'
  | 'getRunRaw'
  | 'insertRunRow'
  | 'getTask'
  | 'createTask'
  | 'listTasks'
  | 'requireRun'
  | 'rememberRunCoordinatorHandle'
>

export function assertRecordedRoute(
  visit: PipelineVisit,
  recorded: string[],
  next: string[] | undefined,
  decision: PipelineRoute
): void {
  if (
    !isDeepStrictEqual(recorded, next) ||
    ('acceptance' in decision && !isDeepStrictEqual(visit.acceptance, decision.acceptance))
  ) {
    throw new Error('This visit already has a different route.')
  }
}

export function startVisit(
  db: PipelineWriteStore,
  runId: string,
  state: PipelineExecution,
  context: string,
  nodeId: string,
  parents: string[],
  retryAttempt?: number
) {
  const node = state.graph.nodes.find((entry) => entry.id === nodeId)!
  const round = 1 + state.visits.filter((visit) => visit.nodeId === nodeId).length
  const reports = parents.map((id) => {
    const task = db.getTask(id)!
    const evidence = state.visits.find((visit) => visit.taskId === id)?.github
    const checked = evidence
      ? `[Mio GitHub evidence: ${JSON.stringify(evidence).slice(0, 3500)}]`
      : ''
    return [checked, `${task.task_title}: ${(task.result ?? task.status).slice(0, 2000)}`]
      .filter(Boolean)
      .join('\n')
  })
  const task = db.createTask({
    runId,
    taskTitle: `${node.name ?? node.id} · ${round}`,
    spec: [node.prompt, context, ...reports].filter(Boolean).join('\n\n')
  })
  const execution = runtimePipelineNode(node)
    ? undefined
    : resolvePipelineNodeExecution(state.graph.defaults, node, state.graph.overrides?.[nodeId])
  state.visits.push({
    taskId: task.id,
    nodeId,
    round,
    parents,
    retryAttempt,
    ...(execution ? { execution } : {})
  })
}

export function saveVisits(db: PipelineWriteStore, runId: string, state: PipelineExecution): void {
  db.db
    .prepare('UPDATE automation_pipeline_executions SET visits = ?, stopped = ? WHERE run_id = ?')
    .run(JSON.stringify(state.visits), state.stopped ?? null, runId)
}

export function saveGraphAndVisits(
  db: PipelineWriteStore,
  runId: string,
  state: PipelineExecution
): void {
  db.db
    .prepare(
      'UPDATE automation_pipeline_executions SET graph = ?, visits = ?, stopped = ? WHERE run_id = ?'
    )
    .run(JSON.stringify(state.graph), JSON.stringify(state.visits), state.stopped ?? null, runId)
}

export function eventContext(
  db: PipelineWriteStore,
  runId: string,
  question?: string,
  decision?: PipelineRoute
): string {
  const context = db.db
    .prepare('SELECT event_context FROM automation_pipeline_executions WHERE run_id = ?')
    .get(runId)?.event_context
  if (typeof context !== 'string') {
    throw new Error('Missing workflow context.')
  }
  const answer =
    question && decision && 'reason' in decision && decision.reason
      ? `Question: ${question}\nDecision: ${decision.reason}`
      : undefined
  return [context, answer].filter(Boolean).join('\n\n')
}

export function retryFailedWorker(
  db: PipelineWriteStore,
  runId: string,
  state: PipelineExecution,
  visit: PipelineVisit
): void {
  if (visit.routeEvidence?.reason === 'worker-failed') {
    return
  }
  if (db.getTask(visit.taskId)?.status !== 'failed' || !pipelineWorkerCanRetry(state, visit)) {
    throw new Error('This worker is not eligible for another attempt.')
  }
  visit.routeEvidence = { by: 'mio', at: Date.now(), reason: 'worker-failed' }
  if (state.visits.length >= state.graph.maxSteps) {
    visit.rejected = [visit.nodeId]
    state.stopped = `The worker retry would exceed the workflow limit of ${state.graph.maxSteps} visits.`
  } else {
    visit.next = [visit.nodeId]
    startVisit(
      db,
      runId,
      state,
      eventContext(db, runId),
      visit.nodeId,
      [...visit.parents, visit.taskId],
      (visit.retryAttempt ?? 1) + 1
    )
  }
  recordPipelineRouteActivity(db, runId, state, visit)
  saveVisits(db, runId, state)
}
