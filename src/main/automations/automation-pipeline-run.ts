import { captureAutomationRunMessage } from './automation-run-message-capture'
import { automationRunMemoryLabel } from '../bots/bot-turn-source'
import { randomUUID } from 'node:crypto'
import { githubWorkflowIssueFromUrl } from '../../shared/automations/github-workflow-gate'
import { runtimePipelineNode } from '../../shared/automations/pipeline-runtime'
import { pipelineWorkerFailureStops } from '../../shared/automations/automation-pipeline'
import { summarizePipelineRun } from '../../shared/automations/pipeline-run-summary'
import { githubWorkflowIssueUrl } from '../../shared/automations/workflow-issue-selection'
import { createMioSessionId } from '../../shared/agent-session/identity/mio-session-address'
import { createPipelineTasks } from '../runtime/orchestration/db/pipeline-writer/pipeline-writer-client'
import { readPipelineExecution } from '../runtime/orchestration/db/tasks/pipeline-execution'
import type { AutomationBotLauncher } from './launch/automation-launch'
import { createAutomationOutputSnapshotBuffer } from './launch/automation-launch'
import type { BotAutomationSessions } from './bot-automation-launch'
import { OWNER_ACTS_FOR } from '../../shared/bots/bot-acts-for'
import {
  automationDeadlinePrompt,
  automationEventAsker,
  automationRunPrompt
} from './automation-event-prompt'
import { automationRunOperationId } from './launch/automation-run-operation'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { AutomationRunCompletionObservation } from './observation/run-completion-watcher'
import { observeManagedPipeline } from './observation/observe-managed-pipeline'

export function pipelineDispatcher(
  sessions: BotAutomationSessions,
  database: () => OrchestrationDb
): AutomationBotLauncher {
  return async ({ automation, run, target }) => {
    const { pipeline } = automation
    const runId = run.orchestrationRunId
    if (!pipeline || !runId) {
      throw new Error('Missing pipeline definition or run identity.')
    }
    const hasGitHubGates = pipeline.nodes.some((node) => node.githubGate)
    const hasRuntimeSteps = pipeline.nodes.some(runtimePipelineNode)
    const hasManualGitHubGates = pipeline.nodes.some(
      (node) => node.githubGate && !node.githubGate.automatic
    )
    const githubIssue =
      run.manualGitHubIssue ??
      (hasGitHubGates && run.event?.source === 'github'
        ? githubWorkflowIssueFromUrl(run.event.url)
        : null)
    if (hasGitHubGates && !githubIssue) {
      throw new Error('GitHub workflow gates require a GitHub issue event.')
    }
    const sessionId = createMioSessionId(randomUUID)
    const asker = run.event ? automationEventAsker(run.event, target.bot.members) : null
    const eventContext = run.manualGitHubIssue
      ? `The user selected GitHub issue ${githubWorkflowIssueUrl(run.manualGitHubIssue)} for this run.`
      : (automation.once?.by !== undefined && run.trigger === 'scheduled'
          ? automationDeadlinePrompt('', automation.once.by, Boolean(automation.on?.length))
          : automationRunPrompt('', run.event, asker)
        ).trimStart()
    const instructions = [
      automation.prompt,
      `You coordinate workflow ${runId}. Each visit gets a new Task and worker chat. Use the orchestration skill and honor the user's latest instructions in this chat, including requests to pause or redirect. The graph snapshot and all visits are in mio orchestration task-list --run ${runId} --graph --brief --full --json.`,
      `Start ready visits with mio orchestration worker-start --run ${runId} --task <taskId> --agent ${target.bot.agent} --worktree current --keep-open (use the user's requested workspace). Use these existing Tasks. End your turn after dispatch and resume on worker mail.`,
      `After a completed visit, read its report and outgoing edges. For matching edges run mio orchestration task-route --run ${runId} --id <completedTaskId> --next <targetNodeId[,targetNodeId...]> once. A back edge starts a fresh round. Use --finish to end that branch early or --hold "<question>" to wait for a user's decision before routing. A leaf ends automatically. Read ready Tasks again after routing. Report a failure or step limit and summarize when finished.`,
      hasRuntimeSteps
        ? 'Mio executes testGate and automatic githubGate visits and routes them from recorded evidence. Leave those visits to Mio and start only agent visits.'
        : undefined,
      githubIssue && hasManualGitHubGates
        ? 'On a node with githubGate, use mio orchestration task-route --verify-github --run <runId> --id <taskId>. On the first checks visit include --pr <number> from the worker report. Mio routes from verified GitHub results. If the gate is waiting, verify again after the checks or user action. Leave merging to the user.'
        : undefined,
      eventContext
    ]
      .filter(Boolean)
      .join('\n\n')
    const automationRun = captureAutomationRunMessage(automation, run, instructions, asker)
    const send = await sessions.startConversation(target.bot, {
      sessionId,
      title: `${run.title} · Coordinator`,
      text: instructions,
      run: {
        messageId: automationRunOperationId(run, 'run-message'),
        memorySource: automationRunMemoryLabel(automation.name, run.event),
        triggeredBy: run.triggeredBy,
        automationRun
      },
      actsFor: {
        actsFor: [...OWNER_ACTS_FOR],
        ...(run.triggeredBy ? { triggeredBy: run.triggeredBy } : {})
      },
      beforeFirstMessage: () =>
        createPipelineTasks(
          database(),
          runId,
          sessionId,
          automation.prompt,
          pipeline,
          eventContext,
          githubIssue ?? undefined,
          hasRuntimeSteps
            ? { cwd: target.cwd, connectionId: target.connectionId ?? undefined }
            : undefined
        )
    })
    return {
      workspaceId: target.workspaceId,
      workspaceDisplayName: target.bot.name,
      terminalSessionId: null,
      sessionKind: 'chat',
      chatSessionId: send.sessionId
    }
  }
}

export function pipelineOutcome(
  db: OrchestrationDb,
  runId: string,
  state = readPipelineExecution(db, runId)
): AutomationRunCompletionObservation | null {
  const visits = state && new Set(state.visits.map((visit) => visit.taskId))
  const tasks = db.listTasks({ runId }).filter((task) => !visits || visits.has(task.id))
  if (state && tasks.length !== state.visits.length) {
    return {
      status: 'dispatch_failed',
      error: 'A workflow visit is missing. Open the coordinator chat to review.'
    }
  }
  if (state?.stopped) {
    return tasks.some((task) => task.status === 'dispatched')
      ? null
      : { status: 'dispatch_failed', error: state.stopped }
  }
  if (!tasks.length) {
    return { status: 'dispatch_failed', error: 'The pipeline task graph is missing.' }
  }
  const failed = tasks.filter((task) => {
    if (task.status !== 'failed') {
      return false
    }
    const visit = state?.visits.find((item) => item.taskId === task.id)
    return !state || !visit || pipelineWorkerFailureStops(state, visit)
  })
  if (failed.length && !tasks.some((task) => task.status === 'dispatched')) {
    return {
      status: 'dispatch_failed',
      error: `${failed
        .map((task) => task.task_title ?? task.id)
        .join(', ')} failed. Open the coordinator chat to review.`
    }
  }
  const redirected = new Set(
    state?.visits
      .filter((visit) => visit.next && visit.routeEvidence?.reason === 'worker-failed')
      .map((visit) => visit.taskId)
  )
  if (!tasks.every((task) => task.status === 'completed' || redirected.has(task.id))) {
    return null
  }
  if (
    state?.visits.some(
      (visit) => !visit.next && state.graph.edges.some((edge) => edge.from === visit.nodeId)
    )
  ) {
    return null
  }
  const output = createAutomationOutputSnapshotBuffer()
  for (const task of tasks) {
    output.append(`${task.task_title ?? task.id}: ${task.result ?? task.status}\n`)
  }
  return { status: 'completed', outputSnapshot: output.snapshot() }
}

/** Reattach to the saved graph after restart. Read after the transaction that emitted the change. */
export async function observePipeline(
  db: OrchestrationDb,
  runId: string,
  signal: AbortSignal,
  onAdvance: () => Promise<void> = async () => {},
  onSummaryChange?: () => void
): Promise<AutomationRunCompletionObservation> {
  signal.throwIfAborted()
  let dirty = false
  let lastSummary: string | undefined
  const { promise, resolve, reject } = Promise.withResolvers<AutomationRunCompletionObservation>()
  const read = () => {
    dirty = false
    if (signal.aborted) {
      return
    }
    try {
      const state = readPipelineExecution(db, runId)
      if (state && onSummaryChange) {
        const summary = JSON.stringify(summarizePipelineRun(state, 'dispatched'))
        if (lastSummary !== undefined && lastSummary !== summary) {
          onSummaryChange()
        }
        lastSummary = summary
      }
      const outcome = pipelineOutcome(db, runId, state)
      if (outcome) {
        resolve(outcome)
      }
    } catch (error) {
      reject(error)
    }
  }
  const stop = db.crewChanges.subscribe((change) => {
    if (!dirty && change.has('topology')) {
      dirty = true
      queueMicrotask(read)
    }
  })
  const stopManaged = observeManagedPipeline({ db, runId, signal, onAdvance, onError: reject })
  const abort = () => reject(new Error('Pipeline observation stopped.'))
  const removeClose = db.onClose(abort)
  signal.addEventListener('abort', abort, { once: true })
  try {
    read()
    return await promise
  } finally {
    stopManaged()
    stop()
    removeClose()
    signal.removeEventListener('abort', abort)
  }
}
