import type { MioSessionId } from '../../../../../shared/agent-session/identity/mio-session-address'
import {
  AutomationPipelineSchema,
  pipelineGraph,
  type AutomationPipeline,
  type PipelineExecution,
  type PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type {
  GitHubWorkflowEvidence,
  GitHubWorkflowIssue
} from '../../../../../shared/automations/github-workflow-gate'
import { OrchestrationError } from '../../orchestration-error'
import { runLifecycleWriteTransaction } from '../lifecycle-write-transaction-runner'
import { transitionLifecycleWithDb } from '../lifecycle-transition'
import {
  runtimePipelineNode,
  type PipelineRuntimeTarget
} from '../../../../../shared/automations/pipeline-runtime'
import type { OrchestrationDb } from '../orchestration-db'
import { readPipelineExecution } from '../tasks/pipeline-execution'
import type {
  PipelineCoordinator,
  PipelineRoute,
  PipelineRouteResult,
  PipelineRuntimeReport
} from './pipeline-writer-protocol'

type PipelineWriteStore = Pick<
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

function startVisit(
  db: PipelineWriteStore,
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
  state.visits.push({ taskId: task.id, nodeId, round, parents })
}

export function createPipelineTasks(
  db: PipelineWriteStore,
  runId: string,
  sessionId: MioSessionId,
  objective: string,
  pipeline: AutomationPipeline,
  context: string,
  assertOpen: () => void = () => {},
  githubIssue?: GitHubWorkflowIssue,
  runtimeTarget?: PipelineRuntimeTarget
): void {
  runLifecycleWriteTransaction(db.db, 'create_pipeline', () => {
    assertOpen()
    const existing = db.getRunRaw(runId)
    if (existing?.coordinator_mio_session_id === sessionId) {
      return
    }
    const graph = {
      ...pipelineGraph(AutomationPipelineSchema.parse(pipeline)),
      ...(githubIssue ? { githubIssue } : {}),
      ...(runtimeTarget ? { runtimeTarget } : {})
    }
    if (!githubIssue && graph.nodes.some((node) => node.githubGate)) {
      throw new Error('GitHub workflow gates require a GitHub issue event.')
    }
    db.insertRunRow(runId, {
      objective,
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorMioSessionId: sessionId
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
    assertOpen()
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

export function routePipelineVisit(
  db: PipelineWriteStore,
  run: PipelineCoordinator,
  taskId: string,
  decision: PipelineRoute,
  assertOpen: () => void = () => {},
  github?: GitHubWorkflowEvidence,
  automatic?: PipelineRuntimeReport
): PipelineRouteResult {
  const runId = run.id
  return runLifecycleWriteTransaction(db.db, 'route_pipeline', () => {
    assertOpen()
    const current = db.getRunRaw(runId)
    if (
      !current ||
      current.legacy !== 0 ||
      current.consumer_generation !== run.consumer_generation ||
      current.coordinator_mio_session_id !== run.coordinator_mio_session_id ||
      current.coordinator_mio_session_id_generation !== run.coordinator_mio_session_id_generation ||
      current.coordinator_handle !== run.coordinator_handle ||
      current.coordinator_pane_key !== run.coordinator_pane_key
    ) {
      throw new OrchestrationError('consumer_fenced', 'The workflow coordinator changed.', {
        effectsApplied: false
      })
    }
    const state = readPipelineExecution(db, runId)
    const visit = state?.visits.find((entry) => entry.taskId === taskId)
    const task = db.getTask(taskId)
    if (!state || !visit || task?.run_id !== runId) {
      throw new Error('Unknown workflow visit.')
    }
    const node = state.graph.nodes.find((entry) => entry.id === visit.nodeId)
    if (runtimePipelineNode(node) !== Boolean(automatic)) {
      throw new Error('This workflow visit is managed by Mio.')
    }
    const next = 'next' in decision ? [...decision.next].sort() : undefined
    const recorded = visit.rejected ?? visit.next
    if (recorded) {
      if (JSON.stringify(recorded) !== JSON.stringify(next)) {
        throw new Error('This visit already has a different route.')
      }
      return { task, stopped: state.stopped, github: visit.github }
    }
    if (state.stopped) {
      throw new Error(state.stopped)
    }
    if (task.status !== 'completed' && !(automatic && task.status === 'ready')) {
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
    const gate = node?.githubGate
    if (gate && next && (!github || github.kind !== gate.kind)) {
      throw new Error('Verify the GitHub gate before routing this visit.')
    }
    if (github) {
      if (
        !gate ||
        github.kind !== gate.kind ||
        state.visits.some((other) => other.github && other.github.number !== github.number)
      ) {
        throw new Error('This workflow is already bound to a different pull request.')
      }
      visit.github = github
    }
    if (automatic && task.status === 'ready') {
      transitionLifecycleWithDb(db.db, {
        entity: 'task',
        id: taskId,
        from: 'ready',
        to: 'completed',
        projection: { result: automatic.result, completed_at: new Date().toISOString() }
      })
    }
    if (automatic?.test) {
      visit.test = automatic.test
    }
    delete visit.awaitingGitHubChecks
    if ('hold' in decision) {
      visit.hold = decision.hold
      if (github?.kind === 'checks' && github.state === 'pending') {
        visit.awaitingGitHubChecks = true
      }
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
    assertOpen()
    return {
      task: db.getTask(taskId)!,
      stopped: state.stopped,
      hold: visit.hold,
      github: visit.github
    }
  })
}
