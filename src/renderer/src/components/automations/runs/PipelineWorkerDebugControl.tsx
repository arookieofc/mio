import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { currentDebugConnection } from '@/store/debug/debug-runtime-connection'
import { useDebugSessionStore } from '@/store/debug/use-debug-session-store'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

async function toggleWorkerDebugControl(
  connection: NonNullable<ReturnType<typeof currentDebugConnection>>,
  assigned: boolean,
  dispatchId: string,
  callbacks: {
    setBusy: (busy: boolean) => void
    setError: (error: string) => void
    setState: (state: { dispatchId: string | null }) => void
  }
): Promise<void> {
  callbacks.setBusy(true)
  callbacks.setError('')
  try {
    callbacks.setState(
      await connection.taskControl(assigned ? { kind: 'takeover' } : { kind: 'grant', dispatchId })
    )
  } catch (cause) {
    callbacks.setError(cause instanceof Error ? cause.message : String(cause))
  } finally {
    callbacks.setBusy(false)
  }
}

export function PipelineWorkerDebugControl({
  worker,
  target
}: {
  worker: OrchestrationSessionWorker
  target: RuntimeClientTarget
}) {
  const t = useTranslate()
  const session = useDebugSessionStore((state) => state.activeSessionId)
  const [state, setState] = useState<{ dispatchId: string | null }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = currentDebugConnection()
  const connection =
    session !== null &&
    worker.worktreeId === active?.context.worktreeId &&
    target.kind === active.target.kind &&
    (target.kind !== 'environment' ||
      (active.target.kind === 'environment' &&
        target.environmentId === active.target.environmentId))
      ? active
      : undefined

  useEffect(() => {
    if (!connection) {
      return
    }
    let open = true
    void connection.taskControl({ kind: 'status' }).then(
      (result) => {
        if (open) {
          setState(result)
        }
      },
      () => {
        if (open) {
          setState(undefined)
        }
      }
    )
    return () => {
      open = false
    }
  }, [connection])

  const assigned = state?.dispatchId === worker.dispatchId
  if (!connection || !state || (!assigned && (worker.state !== 'working' || state.dispatchId))) {
    return null
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="xs"
        disabled={busy}
        onClick={() =>
          void toggleWorkerDebugControl(connection, assigned, worker.dispatchId, {
            setBusy,
            setError,
            setState
          })
        }
      >
        {assigned
          ? t('automations.pipeline.debug.takeover', 'Take over debugger')
          : t('automations.pipeline.debug.delegate', 'Let worker control debugger')}
      </Button>
      {assigned && (
        <span role="status" className="text-muted-foreground">
          {t('automations.pipeline.debug.delegated', 'Worker has control of this debug session.')}
        </span>
      )}
      {error && (
        <span role="alert" className="text-destructive">
          {error}
        </span>
      )}
    </div>
  )
}
