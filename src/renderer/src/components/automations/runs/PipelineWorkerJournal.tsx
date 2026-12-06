import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { AgentSessionHistoryResult } from '../../../../../shared/agent-session/agent-session-wire'
import type { AgentJournalCursor } from '../../../../../shared/agent-session/journal/agent-session-journal-identity'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import type { PipelineCommitEvidence } from '../../../../../shared/automations/pipeline-commit-evidence'
import { isNativeChatFileCountPath } from '../../../../../shared/native-chat/tools/native-chat-edit-patch-files'
import { nativeChatFullCommand } from '../../../../../shared/native-chat/tools/native-chat-tool-input-text'
import { nativeChatToolCategory } from '../../../../../shared/native-chat/tools/native-chat-tool-icon'
import { toolFilePath } from '../../../../../shared/native-chat/tools/native-chat-tool-summary'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { formatAutomationDateTime } from '../automation-page-parts'

type JournalTarget = {
  target: RuntimeClientTarget
  sessionId: string
  pairingRevision?: number
  commitEvidence?: PipelineCommitEvidence
  startedAt: number
  settledAt: number | null
}

function fileEvidence(item: AgentJournalRenderItem, t: Translate) {
  const { body } = item
  if (body.kind === 'diff') {
    return body.paths?.length || !isNativeChatFileCountPath(body.path)
      ? journalActivity(item, t)
      : null
  }
  if (
    body.kind !== 'tool-call' ||
    body.state !== 'completed' ||
    nativeChatFullCommand(body.input)
  ) {
    return null
  }
  const category = nativeChatToolCategory(body.name, body.mcpIdentity)
  const detail = toolFilePath(body.input)
  if (
    !detail ||
    isNativeChatFileCountPath(detail) ||
    (category !== 'read' && category !== 'fileChange')
  ) {
    return null
  }
  return {
    label:
      category === 'read'
        ? t('automations.pipeline.workerJournal.fileRead', 'File read')
        : t('automations.pipeline.workerJournal.change', 'Recorded change'),
    detail
  }
}

function journalActivity(item: AgentJournalRenderItem, t: Translate) {
  const { body } = item
  if (body.kind === 'tool-call') {
    const status = {
      running: t('automations.pipeline.current.working', 'Worker running'),
      completed: t('bots.activity.completed', 'Completed'),
      failed: t('auto.components.automations.automationPageParts.runStatusDispatchFailed', 'Failed')
    }
    return { label: body.name, detail: toolFilePath(body.input), status: status[body.state] }
  }
  if (body.kind === 'diff') {
    return {
      label: t('automations.pipeline.workerJournal.change', 'Recorded change'),
      detail: body.paths?.join(', ') ?? body.path
    }
  }
  if (body.kind === 'approval') {
    return {
      label: body.title,
      status:
        body.resolution.state === 'pending'
          ? t('automations.pipeline.current.approval', 'Approval requested')
          : body.resolution.state === 'resolved'
            ? t('automations.pipeline.workerJournal.resolved', 'Approval resolved')
            : t('automations.pipeline.workerJournal.cancelled', 'Approval cancelled')
    }
  }
  return null
}

export function PipelineWorkerJournal(props: JournalTarget) {
  const t = useTranslate()
  const [expanded, setExpanded] = useState(false)
  return (
    <details onToggle={(event) => setExpanded(event.currentTarget.open)} className="mt-2 text-xs">
      <summary className="cursor-pointer text-muted-foreground focus-visible:outline-ring">
        {t('automations.pipeline.workerJournal.title', 'Worker tools and approvals')}
      </summary>
      {expanded && <WorkerJournalPage {...props} />}
    </details>
  )
}

function WorkerJournalPage({
  target,
  sessionId,
  pairingRevision,
  commitEvidence,
  startedAt,
  settledAt
}: JournalTarget) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [before, setBefore] = useState<AgentJournalCursor>()
  const [state, setState] = useState<{
    items?: AgentJournalRenderItem[]
    older?: AgentJournalCursor
    error?: boolean
  }>({})
  const [loading, setLoading] = useState(true)
  const [showFileEvidence, setShowFileEvidence] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    void callRuntimeRpc<AgentSessionHistoryResult>(
      target,
      'agentSession.history',
      { sessionId, direction: before ? 'before' : 'tail', cursor: before, limit: 40 },
      {
        background: true,
        expectedEnvironmentPairingRevision: pairingRevision,
        signal: controller.signal
      }
    ).then(
      ({ page }) => {
        if (!controller.signal.aborted) {
          setState({
            items: page.items,
            older: page.hasOlder ? (page.window.oldest ?? undefined) : undefined
          })
          setLoading(false)
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setState({ error: true })
          setLoading(false)
        }
      }
    )
    return () => controller.abort()
  }, [before, pairingRevision, sessionId, target])

  const audit = showFileEvidence ? commitEvidence : undefined
  const beforeTest = Math.min(audit?.observedThrough ?? Infinity, settledAt ?? Infinity)
  const rows = state.items?.toReversed().flatMap((item) => {
    const insideAttempt = item.observedAt >= startedAt && item.observedAt <= beforeTest
    const activity = audit ? insideAttempt && fileEvidence(item, t) : journalActivity(item, t)
    return activity ? [{ item, activity }] : []
  })
  return (
    <div className="mt-1 grid gap-2 rounded-md border px-2 py-1.5">
      {commitEvidence && (
        <div className="grid gap-1">
          <Button
            size="xs"
            variant={showFileEvidence ? 'secondary' : 'outline'}
            aria-pressed={showFileEvidence}
            className="justify-self-start"
            onClick={() => setShowFileEvidence((shown) => !shown)}
          >
            {commitEvidence.kind === 'commit'
              ? t('automations.pipeline.workerJournal.committedFiles', 'File evidence for commit')
              : t(
                  'automations.pipeline.workerJournal.fileEvidence',
                  'File evidence for tested commit'
                )}
            <code title={commitEvidence.sha}>{commitEvidence.sha.slice(0, 12)}</code>
          </Button>
          {audit && (
            <p className="text-muted-foreground">
              {audit.kind === 'commit'
                ? t(
                    'automations.pipeline.workerJournal.commitScope',
                    'File tools and diffs observed before the commit. Shell file access is outside this evidence.'
                  )
                : t(
                    'automations.pipeline.workerJournal.scope',
                    'File tools and diffs observed before the test. Shell file access is outside this evidence.'
                  )}
            </p>
          )}
        </div>
      )}
      {audit?.kind === 'commit' && audit.paths && (
        <details>
          <summary className="cursor-pointer">
            {t('automations.pipeline.workerJournal.changedPaths', 'Paths changed in the commit')}
          </summary>
          <ul className="mt-1 grid gap-0.5 font-mono text-muted-foreground">
            {audit.paths.map((path) => (
              <li className="wrap-break-word" key={path}>
                {path}
              </li>
            ))}
          </ul>
        </details>
      )}
      {loading ? (
        <p role="status" className="text-muted-foreground">
          {t('automations.pipeline.workerJournal.loading', 'Loading worker activity…')}
        </p>
      ) : state.error ? (
        <p role="status" className="text-muted-foreground">
          {t('automations.pipeline.workerJournal.unavailable', 'Worker history is unavailable.')}
        </p>
      ) : (
        !rows?.length && (
          <p className="text-muted-foreground">
            {audit
              ? t('automations.pipeline.workerJournal.noFiles', 'No file evidence on this page.')
              : t(
                  'automations.pipeline.workerJournal.empty',
                  'No tool or approval events on this page.'
                )}
          </p>
        )
      )}
      <ol className="grid gap-1">
        {rows?.map(({ item, activity }) => (
          <li key={item.itemId} className="grid gap-0.5">
            <div className="flex flex-wrap gap-x-2">
              <span className="min-w-0 wrap-break-word font-medium">{activity.label}</span>
              {'status' in activity && activity.status && (
                <span className="text-muted-foreground">{activity.status}</span>
              )}
              <time className="text-muted-foreground">
                {formatAutomationDateTime(item.observedAt, t, locale)}
              </time>
            </div>
            {activity.detail && (
              <p className="wrap-break-word text-muted-foreground">{activity.detail}</p>
            )}
          </li>
        ))}
      </ol>
      {state.older && (
        <Button
          size="xs"
          variant="ghost"
          className="justify-self-start"
          disabled={loading}
          onClick={() => {
            setLoading(true)
            setBefore(state.older)
          }}
        >
          {t('automations.pipeline.activity.older', 'Load earlier events')}
        </Button>
      )}
    </div>
  )
}
