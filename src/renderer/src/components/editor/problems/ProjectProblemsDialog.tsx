import type { WorkspacePanelRequest } from '../workspace-panel/workspace-panel-state'
import { ProblemList } from './ProblemList'
import { useEffect, useState } from 'react'
import { SecuritySurface } from '@/components/ui/security-surface'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { editorWorkspaceClient } from '@/lib/editor/file-operations/editor-workspace-client'
import { openEditorSource } from '@/lib/editor/file-operations/editor-source-location'
import {
  isWindowsAbsolutePathLike,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type {
  TaskProblemPage,
  ProblemsPage,
  ProblemsOperation,
  ProblemsResult,
  WorkspaceProblem
} from '../../../../../shared/rpc-contract/editor/openidea-problems'
import { WorkspaceToolEntry } from '../tools/WorkspaceToolEntry'
import { inspectWorkspaceDrafts } from './inspect-workspace-drafts'
import { ProblemResults } from './ProblemResults'

export default function ProjectProblemsDialog() {
  const t = useTranslate()
  const close = useAppStore((s) => s.closeModal)
  const data = useAppStore((s) => s.modalData)
  const host = typeof data.hostId === 'string' ? parseExecutionHostId(data.hostId) : null
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
    >
      <DialogContent surface="security" size="list" showCloseButton phoneSheet scrollable>
        <DialogHeader>
          <DialogTitle>{t('projectProblems.title', 'Workspace problems')}</DialogTitle>
          <DialogDescription>
            {t(
              'projectProblems.description',
              'Review build problems and inspect files with the language servers on this workspace host.'
            )}
          </DialogDescription>
        </DialogHeader>
        {host && typeof data.worktreeId === 'string' && (
          <WorkspaceProblems
            key={JSON.stringify([data.worktreeId, host.id, data.pairingRevision])}
            taskRun={typeof data.taskRun === 'string' ? data.taskRun : undefined}
            hostId={host.id}
            worktreeId={data.worktreeId}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Client = NonNullable<ReturnType<typeof editorWorkspaceClient>>
function call(client: Client, operation: ProblemsOperation) {
  return client.request<ProblemsResult>('editor.projectProblems', { operation })
}
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function openProblemSource(
  client: Client,
  handle: string,
  index: number,
  kind: 'source' | 'taskSource' = 'source'
) {
  const reply = await call(client, { kind, handle, index })
  if (reply.kind !== 'source' || !reply.location) {
    return false
  }
  const { relativePath, line, column } = reply.location
  const { workspace } = client
  client.assertCurrent()
  const filePath = isWindowsAbsolutePathLike(workspace.root)
    ? resolveRuntimePath(workspace.root, relativePath)
    : `${workspace.root.replace(/\/$/, '')}/${relativePath}`
  openEditorSource(filePath, line, column, workspace)
  client.finishNavigation()
  return true
}

export function WorkspaceProblems({
  taskRun,
  panel,
  hostId,
  worktreeId
}: {
  panel?: WorkspacePanelRequest
  taskRun?: string
  hostId: ExecutionHostId
  worktreeId: string
}) {
  const t = useTranslate()
  const [client] = useState(() =>
    editorWorkspaceClient(worktreeId, hostId, 'project-problems', panel)
  )
  const [tasks, setTasks] = useState<TaskProblemPage>()
  const [taskOffset, setTaskOffset] = useState(0)
  const [taskSeverity, setTaskSeverity] = useState<WorkspaceProblem['severity']>()
  const [offset, setOffset] = useState(0)
  const [severity, setSeverity] = useState<WorkspaceProblem['severity']>()
  const [page, setPage] = useState<ProblemsPage | null>()
  const [revision, refresh] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!client) {
      return
    }
    const current = client
    let active = true
    let timer: ReturnType<typeof setTimeout>
    async function read() {
      try {
        const reply = await call(current, {
          kind: 'read',
          offset,
          severity,
          tasks: { offset: taskOffset, severity: taskSeverity, handle: taskRun }
        })
        if (!active || reply.kind !== 'page') {
          return
        }
        setPage(reply.page)
        setTasks(reply.tasks)
        if (taskOffset && taskOffset >= (reply.tasks?.matching ?? 0)) {
          setTaskOffset(0)
        }
        if (offset && offset >= (reply.page?.matching ?? 0)) {
          setOffset(0)
        }
        if (
          reply.tasks?.active ||
          reply.page?.state === 'running' ||
          reply.page?.state === 'cancelling'
        ) {
          timer = setTimeout(() => void read(), 700)
        }
      } catch (reason) {
        if (active) {
          setError(message(reason))
        }
      }
    }
    void read()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [client, offset, severity, revision, taskRun, taskOffset, taskSeverity])

  if (!client) {
    return (
      <p role="alert">
        {t('projectProblems.unavailable', 'Connect to the workspace host and reopen this dialog.')}
      </p>
    )
  }
  async function act(action: 'start' | 'cancel' | 'trust' | { index: number; runHandle?: string }) {
    if (!client || busy) {
      return
    }
    setBusy(true)
    setError('')
    try {
      if (typeof action === 'object') {
        const handle = action.runHandle ?? page?.handle
        if (
          !handle ||
          !(await openProblemSource(
            client,
            handle,
            action.index,
            action.runHandle ? 'taskSource' : 'source'
          ))
        ) {
          setError(
            t('projectProblems.noSource', 'This file is no longer available in the workspace.')
          )
        }
      } else if (action === 'cancel' && page) {
        await call(client, { kind: 'cancel', handle: page.handle })
      } else {
        if (action === 'trust' && page?.restrictedRoot) {
          await client.trust(page.restrictedRoot)
        }
        await inspectWorkspaceDrafts(client, page?.handle ?? null)
        setOffset(0)
      }
    } catch (reason) {
      setError(message(reason))
    }
    setBusy(false)
    refresh((value) => value + 1)
  }
  const running = page?.state === 'running' || page?.state === 'cancelling'
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {page?.restrictedRoot ? (
          <SecuritySurface>
            <Button size="sm" disabled={busy} onClick={() => void act('trust')}>
              {t('projectRun.trust', 'Trust this project')}
            </Button>
          </SecuritySurface>
        ) : running ? (
          <Button
            size="sm"
            variant="outline"
            disabled={busy || page.state === 'cancelling'}
            onClick={() => void act('cancel')}
          >
            {t('projectProblems.cancel', 'Cancel inspection')}
          </Button>
        ) : (
          <Button size="sm" disabled={busy || page === undefined} onClick={() => void act('start')}>
            {page
              ? t('projectProblems.rescan', 'Inspect again')
              : t('projectProblems.start', 'Inspect workspace')}
          </Button>
        )}
        <WorkspaceToolEntry workspace={{ hostId, worktreeId }} kind="languageServer" />
        {error && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setError('')
              refresh((value) => value + 1)
            }}
          >
            {t('projectRun.retry', 'Retry')}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="break-words text-sm text-destructive">
          {error}
        </p>
      )}
      {page?.restrictedRoot && (
        <SecuritySurface>
          <p className="break-all text-sm">
            {t('projectProblems.trust', 'Trust this directory to run its language servers.')}{' '}
            <code>{page.restrictedRoot}</code>
          </p>
        </SecuritySurface>
      )}
      {tasks && (tasks.total > 0 || taskRun || tasks.active) && (
        <section className="flex min-w-0 flex-col gap-2 border-t border-border pt-3">
          <p role="status" className="text-sm">
            {t('projectProblems.buildCount', 'Build problems: {{count}}', { count: tasks.total })}
          </p>
          {tasks.stored < tasks.total && (
            <p className="text-xs text-muted-foreground">
              {t('projectProblems.limit', 'Available results: {{stored}} of {{total}}', {
                stored: tasks.stored,
                total: tasks.total
              })}
            </p>
          )}
          {tasks.stored > 0 && (
            <ProblemList
              page={tasks}
              offset={taskOffset}
              setOffset={setTaskOffset}
              severity={taskSeverity}
              setSeverity={(value) => {
                setTaskSeverity(value)
                setTaskOffset(0)
              }}
              busy={busy}
              open={(item) => void act(item)}
            />
          )}
        </section>
      )}
      {page && !page.restrictedRoot && (
        <ProblemResults
          page={page}
          busy={busy}
          offset={offset}
          setOffset={setOffset}
          severity={severity}
          setSeverity={(value) => {
            setSeverity(value)
            setOffset(0)
          }}
          open={(index) => void act({ index })}
        />
      )}
    </div>
  )
}
