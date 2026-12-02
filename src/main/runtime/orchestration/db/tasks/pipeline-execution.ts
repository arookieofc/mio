import type { OrcaSessionId } from '../../../../../shared/agent-session/identity/orca-session-address'
import {
  AutomationPipelineSchema,
  pipelineGraph,
  type AutomationPipeline,
  type PipelineExecution,
  type PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import { runLifecycleWriteTransaction } from '../lifecycle-write-transaction-runner'
import type { TaskRow } from '../orchestration-records'
import type { OrchestrationDb } from '../orchestration-db'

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
  db: OrchestrationDb,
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

function startVisit(
  db: OrchestrationDb,
  runId: string,
  state: PipelineExecution,
  context: string,
  nodeId: string,
  parents: string[]
) {
  const node = state.graph.nodes.find((entry) => entry.id === nodeId)!
  const round = 1 + state.visits.filter((visit) => visit.nodeId === nodeId).length
  const reports = parents.map((id) => {
    const task = db.getTask(id)!
    return `${task.task_title}: ${(task.result ?? task.status).slice(0, 2000)}`
  })
  const task = db.createTask({
    runId,
    taskTitle: `${node.name ?? node.id} · ${round}`,
    spec: [node.prompt, context, ...reports].filter(Boolean).join('\n\n')
  })
  state.visits.push({ taskId: task.id, nodeId, round, parents })
}

export function createPipelineTasks(
  db: OrchestrationDb,
  runId: string,
  sessionId: OrcaSessionId,
  objective: string,
  pipeline: AutomationPipeline,
  context: string
): void {
  runLifecycleWriteTransaction(db.db, 'create_pipeline', () => {
    const existing = db.getRun(runId)
    if (existing?.coordinator_orca_session_id === sessionId) {
      return
    }
    const graph = pipelineGraph(AutomationPipelineSchema.parse(pipeline))
    db.insertRunRow(runId, {
      objective,
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: sessionId
    })
    const state: PipelineExecution = { graph, visits: [] }
    for (const id of graph.entry) {
      startVisit(db, runId, state, context, id, [])
    }
    db.db
      .prepare(
        'INSERT INTO automation_pipeline_executions(run_id, graph, event_context, visits) VALUES (?, ?, ?, ?)'
      )
      .run(runId, JSON.stringify(graph), context, JSON.stringify(state.visits))
  })
}

// Each all-input visit consumes one previously unused arrival on every incoming edge.
function arrivalParents(
  state: PipelineExecution,
  source: PipelineVisit,
  to: string
): string[] | undefined {
  if (state.graph.nodes.find((node) => node.id === to)?.join !== 'all') {
    return [source.taskId]
  }
  const used = new Set(
    state.visits.filter((visit) => visit.nodeId === to).flatMap((visit) => visit.parents)
  )
  const parents: string[] = []
  for (const edge of state.graph.edges.filter((edge) => edge.to === to)) {
    const arrival = state.visits.find(
      (visit) => visit.nodeId === edge.from && visit.next?.includes(to) && !used.has(visit.taskId)
    )
    if (!arrival) {
      return undefined
    }
    parents.push(arrival.taskId)
  }
  return parents
}

export type PipelineRoute = { next: string[] } | { hold: string }

export function routePipelineVisit(
  db: OrchestrationDb,
  runId: string,
  taskId: string,
  decision: PipelineRoute
) {
  const result = runLifecycleWriteTransaction(db.db, 'route_pipeline', () => {
    const state = readPipelineExecution(db, runId)
    const visit = state?.visits.find((entry) => entry.taskId === taskId)
    const task = db.getTask(taskId)
    if (!state || !visit || task?.run_id !== runId) {
      throw new Error('Unknown workflow visit.')
    }
    const next = 'next' in decision ? [...decision.next].sort() : undefined
    const recorded = visit.rejected ?? visit.next
    if (recorded) {
      if (JSON.stringify(recorded) !== JSON.stringify(next)) {
        throw new Error('This visit already has a different route.')
      }
      return { task, stopped: state.stopped }
    }
    if (state.stopped) {
      throw new Error(state.stopped)
    }
    if (task.status !== 'completed') {
      throw new Error('Route a visit after its worker completes.')
    }
    const outgoing = state.graph.edges.filter((edge) => edge.from === visit.nodeId)
    if (!outgoing.length) {
      throw new Error('This visit ends its branch automatically.')
    }
    if (
      db
        .listTasks({ runId, status: 'failed' })
        .some((failed) => state.visits.some((entry) => entry.taskId === failed.id))
    ) {
      throw new Error('A task failed in this workflow.')
    }
    if ('hold' in decision) {
      visit.hold = decision.hold
    } else if (next) {
      if (
        new Set(next).size !== next.length ||
        next.some((id) => !outgoing.some((edge) => edge.to === id))
      ) {
        throw new Error('Choose distinct targets of outgoing edges.')
      }
      visit.next = next
      delete visit.hold
      const starts = next.flatMap((id) => {
        const parents = arrivalParents(state, visit, id)
        return parents ? [{ id, parents }] : []
      })
      if (state.visits.length + starts.length > state.graph.maxSteps) {
        delete visit.next
        visit.rejected = next
        state.stopped = `The requested route would exceed the workflow limit of ${state.graph.maxSteps} visits. No visits were added.`
      } else if (starts.length) {
        const context = db.db
          .prepare('SELECT event_context FROM automation_pipeline_executions WHERE run_id = ?')
          .get(runId)!.event_context
        if (typeof context !== 'string') {
          throw new Error('Missing workflow context.')
        }
        for (const { id, parents } of starts) {
          startVisit(db, runId, state, context, id, parents)
        }
      }
    }
    db.db
      .prepare('UPDATE automation_pipeline_executions SET visits = ?, stopped = ? WHERE run_id = ?')
      .run(JSON.stringify(state.visits), state.stopped ?? null, runId)
    return { task, stopped: state.stopped }
  })
  db.crewChanges.notify(new Set(['topology']))
  const session = db.getRun(runId)?.coordinator_orca_session_id
  if (session) {
    db.sessionWorkersListener?.(session)
  }
  return result
}
