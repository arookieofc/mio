import { runtimePipelineNode } from '../../../shared/automations/pipeline-runtime'
import { didAutomationPrecheckPass } from '../../../shared/automations/launch/automation-precheck'
import { addPRRefreshOutcomeObserver } from '../../github/pull-requests/refresh/pr-refresh-coordinator'
import type { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { routePipelineVisit } from '../../runtime/orchestration/db/pipeline-writer/pipeline-writer-client'
import { readPipelineExecution } from '../../runtime/orchestration/db/tasks/pipeline-execution'
import { executePipelineGitHubGate, samePipelineGitHubHold } from './pipeline-github-execution'
import { executePipelineTest, pipelineTestReport } from './pipeline-test-execution'

const QUIET_RECHECK_MS = 45_000

export async function advanceManagedPipeline(
  db: OrchestrationDb,
  runId: string,
  signal: AbortSignal
) {
  signal.throwIfAborted()
  const state = readPipelineExecution(db, runId)
  const run = db.getRunRaw(runId)
  if (!state || state.stopped || !run || !state.graph.nodes.some(runtimePipelineNode)) {
    return { advanced: false }
  }
  const tasks = new Map(db.listTasks({ runId }).map((task) => [task.id, task.status]))
  if (state.visits.some((visit) => tasks.get(visit.taskId) === 'failed')) {
    return { advanced: false }
  }
  let waitingRepository: string | undefined
  for (const visit of state.visits) {
    if (visit.next || visit.rejected) {
      continue
    }
    const node = state.graph.nodes.find((item) => item.id === visit.nodeId)
    const status = tasks.get(visit.taskId)
    if (node?.testGate && status === 'ready') {
      const gate = node.testGate
      const test = await executePipelineTest(gate, state.graph.runtimeTarget, signal)
      signal.throwIfAborted()
      await routePipelineVisit(
        db,
        run,
        visit.taskId,
        {
          next: [didAutomationPrecheckPass(test) ? gate.passed : gate.failed]
        },
        undefined,
        { result: pipelineTestReport(test), test }
      )
      return { advanced: true }
    }
    if (node?.githubGate?.automatic && (status === 'ready' || status === 'completed')) {
      const decision = await executePipelineGitHubGate(state, visit, node.githubGate, signal)
      signal.throwIfAborted()
      if (!samePipelineGitHubHold(visit, decision)) {
        await routePipelineVisit(db, run, visit.taskId, decision.route, decision.evidence, {
          result: 'Mio verifies this gate using GitHub.'
        })
      }
      if ('next' in decision.route) {
        return { advanced: true }
      }
      waitingRepository = state.graph.githubIssue?.repository
    }
  }
  return { advanced: false, waitingRepository }
}

export function observeManagedPipeline(input: {
  db: OrchestrationDb
  runId: string
  signal: AbortSignal
  onAdvance(): Promise<void>
  onError(error: unknown): void
}): () => void {
  if (!readPipelineExecution(input.db, input.runId)?.graph.nodes.some(runtimePipelineNode)) {
    return () => {}
  }
  const controller = new AbortController()
  const signal = AbortSignal.any([input.signal, controller.signal])
  let busy = false
  let dirty = false
  let waitingRepository: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const reconcile = async () => {
    try {
      while (dirty && !signal.aborted) {
        dirty = false
        const state = await advanceManagedPipeline(input.db, input.runId, signal)
        waitingRepository = state.waitingRepository
        if (state.advanced) {
          signal.throwIfAborted()
          await input.onAdvance()
          dirty = true
        }
      }
    } catch (error) {
      if (!signal.aborted) {
        input.onError(error)
      }
    } finally {
      busy = false
      if (waitingRepository && !signal.aborted) {
        // Quiet workflows may have no chat or Explorer watch. Reconcile their saved visit as well.
        timer = setTimeout(wake, QUIET_RECHECK_MS)
        timer.unref()
      }
    }
  }
  const wake = () => {
    if (signal.aborted) {
      return
    }
    dirty = true
    if (!busy) {
      busy = true
      clearTimeout(timer)
      queueMicrotask(() => void reconcile())
    }
  }
  const stopTopology = input.db.crewChanges.subscribe((change) => {
    if (change.has('topology')) {
      wake()
    }
  })
  const stopGitHub = addPRRefreshOutcomeObserver((_candidate, outcome) => {
    if (
      waitingRepository &&
      outcome.kind === 'found' &&
      outcome.pr.url.toLowerCase().startsWith(`https://github.com/${waitingRepository}/pull/`)
    ) {
      wake()
    }
  })
  wake()
  return () => {
    controller.abort()
    clearTimeout(timer)
    stopTopology()
    stopGitHub()
  }
}
