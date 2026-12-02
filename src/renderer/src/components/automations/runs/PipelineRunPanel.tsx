import { useEffect, useMemo, useState } from 'react'
import { MessagesSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { useTranslate } from '@/i18n/use-translate'
import { useOrchestrationSessionsWorkers } from '@/lib/orchestration-session-workers'
import { openOrchestrationWorker } from '@/lib/open-orchestration-worker'
import { activateAiVaultStructuredSession } from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { sendStructuredAgentSessionMessage } from '@/components/native-chat/session/structured/delivery/structured-agent-session-message-sender'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { sessionWorkerNeverStarted } from '../../../../../shared/orchestration-session-workers'
import type { AutomationRun } from '../../../../../shared/automations/history/automation-run'
import type { AutomationAuthorityRef } from '../../../../../shared/automations/ownership/automation-owner-ref'
import { getAutomationAuthorityTarget } from '../hosts/automation-host-client'

type RunTask = { id: string; task_title: string | null; status: string; deps: string }

export function PipelineRunPanel({
  run,
  authority
}: {
  run: AutomationRun
  authority: AutomationAuthorityRef
}) {
  const t = useTranslate()
  const target = useMemo(() => getAutomationAuthorityTarget(authority), [authority])
  const session = run.chatSessionId
  const bySession = useOrchestrationSessionsWorkers(target, session ? [session] : [], {
    visible: true
  })
  const workers = session ? bySession.get(session) : undefined
  const [tasks, setTasks] = useState<RunTask[]>([])
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!session) {
      return
    }
    const controller = new AbortController()
    void callRuntimeRpc<{ tasks: RunTask[] }>(
      target,
      'orchestration.taskList',
      { run: run.orchestrationRunId, brief: true },
      {
        signal: controller.signal,
        background: true,
        expectedEnvironmentPairingRevision:
          authority.kind === 'runtime' ? authority.pairingRevision : undefined
      }
    ).then(
      (result) => {
        if (!controller.signal.aborted) {
          setTasks(result.tasks)
          setError('')
        }
      },
      (cause) => {
        if (!controller.signal.aborted) {
          setError(String(cause))
        }
      }
    )
    return () => controller.abort()
  }, [session, run.orchestrationRunId, run.status, workers, authority, target, attempt])
  const send = async () => {
    if (!session || sending || !message.trim()) {
      return
    }
    setSending(true)
    setNotice('')
    try {
      const pending = sendStructuredAgentSessionMessage({
        sessionId: session,
        target,
        text: message.trim(),
        callerKeepsText: true
      })
      if ((await pending?.outcome) === 'recorded') {
        setMessage('')
        setNotice(t('automations.pipeline.sent', 'Message recorded in the coordinator chat.'))
      } else {
        setNotice(
          t(
            'automations.pipeline.unconfirmed',
            'Open the coordinator chat to check delivery before sending again.'
          )
        )
      }
    } catch (cause) {
      setNotice(String(cause))
    } finally {
      setSending(false)
    }
  }
  const statusLabels: Record<string, string> = {
    pending: t('automations.pipeline.pending', 'Waiting for dependencies'),
    ready: t('automations.pipeline.ready', 'Ready to start'),
    dispatched: t('automations.pipeline.dispatched', 'Worker dispatched'),
    blocked: t('automations.pipeline.blocked', 'Blocked'),
    completed: t('bots.activity.completed', 'Completed'),
    failed: t('auto.components.automations.automationPageParts.runStatusDispatchFailed', 'Failed')
  }
  const names = new Map(tasks.map((task) => [task.id, task.task_title ?? task.id]))
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <MessagesSquare className="size-4" />
          {t('automations.pipeline.coordinator', 'Run coordinator')}
        </h3>
        {session && run.workspaceId && (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void activateAiVaultStructuredSession(
                { structuredSession: { sessionId: session, workspaceId: run.workspaceId! } },
                undefined,
                target
              )
            }
          >
            {t('automations.pipeline.openChat', 'Open coordinator chat')}
          </Button>
        )}
      </div>
      {run.coordinatorTurnCompletedAt && run.status === 'dispatched' ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'automations.pipeline.awaiting',
            'The coordinator finished its first turn. Workflow nodes are still open.'
          )}
        </p>
      ) : null}
      {session && (
        <div className="flex flex-col items-start gap-2">
          <Textarea
            value={message}
            disabled={sending}
            aria-label={t('automations.pipeline.message', 'Message the coordinator')}
            placeholder={t(
              'automations.pipeline.placeholder',
              'Ask for progress or change this run’s plan…'
            )}
            onChange={(e) => setMessage(e.target.value)}
          />
          <Button size="sm" disabled={!message.trim() || sending} onClick={() => void send()}>
            {t('automations.pipeline.send', 'Send to coordinator')}
          </Button>
          {notice && (
            <p role="status" className="text-xs text-muted-foreground">
              {notice}
            </p>
          )}
        </div>
      )}
      {session && (
        <div className="flex items-center justify-between border-t pt-2">
          <h4 className="text-sm font-medium">{t('automations.pipeline.nodes', 'Nodes')}</h4>
          <Button size="sm" variant="ghost" onClick={() => setAttempt((value) => value + 1)}>
            {t('automations.pipeline.refresh', 'Refresh nodes')}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <ul className="grid gap-2">
        {tasks.map((task) => {
          const worker = workers?.find(
            (entry) => entry.runId === run.orchestrationRunId && entry.taskId === task.id
          )
          const dependencies: string[] = JSON.parse(task.deps)
          return (
            <li key={task.id} className="flex flex-wrap items-center gap-3 rounded-md border p-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium">{task.task_title ?? task.id}</p>
                <p className="text-xs text-muted-foreground">
                  {statusLabels[task.status] ?? task.status}
                  {dependencies.length
                    ? ` · ${t('automations.pipeline.waitsFor', 'Waits for {{nodes}}', {
                        nodes: dependencies.map((id) => names.get(id) ?? id).join(', ')
                      })}`
                    : ''}
                </p>
              </div>
              {worker && !sessionWorkerNeverStarted(worker) && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openOrchestrationWorker(worker, target)}
                >
                  {t('automations.pipeline.openWorker', 'Open worker')}
                </Button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
