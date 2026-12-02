import { captureAutomationRunMessage } from './automation-run-message-capture'
import { automationRunMemoryLabel } from '../bots/bot-turn-source'
import { randomUUID } from 'node:crypto'
import {
  createOrcaSessionId,
  type OrcaSessionId
} from '../../shared/agent-session/identity/orca-session-address'
import {
  orderedPipelineNodes,
  type AutomationPipeline
} from '../../shared/automations/automation-pipeline'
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
import { runLifecycleWriteTransaction } from '../runtime/orchestration/db/lifecycle-write-transaction-runner'
import type { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import type { AutomationRunCompletionObservation } from './observation/run-completion-watcher'

export function createPipelineTasks(
  db: OrchestrationDb,
  runId: string,
  sessionId: OrcaSessionId,
  objective: string,
  pipeline: AutomationPipeline,
  eventContext: string
): void {
  runLifecycleWriteTransaction(db.db, 'create_pipeline', () => {
    const existing = db.getRun(runId)
    if (existing?.coordinator_orca_session_id === sessionId) {
      return
    }
    db.insertRunRow(runId, {
      objective,
      coordinatorHandle: null,
      coordinatorPaneKey: null,
      coordinatorOrcaSessionId: sessionId
    })
    const ids = new Map<string, string>()
    for (const node of orderedPipelineNodes(pipeline)) {
      const task = db.createTask({
        runId,
        taskTitle: node.name ?? node.id,
        spec: [node.prompt, eventContext].filter(Boolean).join('\n\n'),
        deps: node.dependsOn?.map((id) => ids.get(id)!)
      })
      ids.set(node.id, task.id)
    }
  })
}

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
    const sessionId = createOrcaSessionId(randomUUID)
    const asker = run.event ? automationEventAsker(run.event, target.bot.members) : null
    const eventContext = (
      automation.once?.by !== undefined && run.trigger === 'scheduled'
        ? automationDeadlinePrompt('', automation.once.by, Boolean(automation.on?.length))
        : automationRunPrompt('', run.event, asker)
    ).trimStart()
    const instructions = [
      automation.prompt,
      `You are the dedicated coordinator of pipeline ${runId}. Its Tasks already exist. The user can talk to you here and to each worker separately.`,
      `Use the orchestration skill. Read orca orchestration task-list --run ${runId} --ready. Start each ready Task using orca orchestration worker-start --run ${runId} --task <id> --agent ${target.bot.agent} --worktree current --keep-open. Use the workspace the user specifies if different. Give each Task its own session.`,
      'Pass relevant upstream results to dependent workers. End your turn after dispatch. On worker mail, handle questions and failures, check ready Tasks again, and summarize the outcome here. Honor changes the user gives you in this chat.',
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
        createPipelineTasks(database(), runId, sessionId, automation.prompt, pipeline, eventContext)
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
  runId: string
): AutomationRunCompletionObservation | null {
  const tasks = db.listTasks({ runId })
  if (!tasks.length) {
    return { status: 'dispatch_failed', error: 'The pipeline task graph is missing.' }
  }
  const failed = tasks.filter((task) => task.status === 'failed')
  if (failed.length && !tasks.some((task) => task.status === 'dispatched')) {
    return {
      status: 'dispatch_failed',
      error: `${failed
        .map((task) => task.task_title ?? task.id)
        .join(', ')} failed. Open the coordinator chat to review.`
    }
  }
  if (!tasks.every((task) => task.status === 'completed')) {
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
  signal: AbortSignal
): Promise<AutomationRunCompletionObservation> {
  signal.throwIfAborted()
  let dirty = false
  const { promise, resolve, reject } = Promise.withResolvers<AutomationRunCompletionObservation>()
  const read = () => {
    dirty = false
    if (signal.aborted) {
      return
    }
    try {
      const outcome = pipelineOutcome(db, runId)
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
  const abort = () => reject(new Error('Pipeline observation stopped.'))
  const removeClose = db.onClose(abort)
  signal.addEventListener('abort', abort, { once: true })
  try {
    read()
    return await promise
  } finally {
    stop()
    removeClose()
    signal.removeEventListener('abort', abort)
  }
}
