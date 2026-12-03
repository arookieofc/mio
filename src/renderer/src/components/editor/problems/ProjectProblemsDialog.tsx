import { useEffect, useState } from 'react'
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
      <DialogContent size="list" showCloseButton phoneSheet scrollable>
        <DialogHeader>
          <DialogTitle>{t('projectProblems.title', 'Workspace problems')}</DialogTitle>
          <DialogDescription>
            {t(
              'projectProblems.description',
              'Inspect project files with the language servers on this workspace host.'
            )}
          </DialogDescription>
        </DialogHeader>
        {host && typeof data.worktreeId === 'string' && (
          <WorkspaceProblems
            key={JSON.stringify([data.worktreeId, host.id, data.pairingRevision])}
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

async function openProblemSource(client: Client, handle: string, index: number) {
  const reply = await call(client, { kind: 'source', handle, index })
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
  useAppStore.getState().closeModal()
  return true
}

function WorkspaceProblems({
  hostId,
  worktreeId
}: {
  hostId: ExecutionHostId
  worktreeId: string
}) {
  const t = useTranslate()
  const [client] = useState(() => editorWorkspaceClient(worktreeId, hostId, 'project-problems'))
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
        const reply = await call(current, { kind: 'read', offset, severity })
        if (!active || reply.kind !== 'page') {
          return
        }
        setPage(reply.page)
        if (offset && offset >= (reply.page?.matching ?? 0)) {
          setOffset(0)
        }
        if (reply.page?.state === 'running' || reply.page?.state === 'cancelling') {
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
  }, [client, offset, severity, revision])

  if (!client) {
    return (
      <p role="alert">
        {t('projectProblems.unavailable', 'Connect to the workspace host and reopen this dialog.')}
      </p>
    )
  }
  async function act(action: 'start' | 'cancel' | 'trust' | number) {
    if (!client || busy) {
      return
    }
    setBusy(true)
    setError('')
    try {
      if (typeof action === 'number' && page) {
        if (!(await openProblemSource(client, page.handle, action))) {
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
          <Button size="sm" disabled={busy} onClick={() => void act('trust')}>
            {t('projectRun.trust', 'Trust this project')}
          </Button>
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
        <p className="break-all text-sm">
          {t('projectProblems.trust', 'Trust this directory to run its language servers.')}{' '}
          <code>{page.restrictedRoot}</code>
        </p>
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
          open={(index) => void act(index)}
        />
      )}
    </div>
  )
}
