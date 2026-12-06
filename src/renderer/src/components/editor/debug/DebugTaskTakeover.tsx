import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { currentDebugConnection } from '@/store/debug/debug-runtime-connection'
import { useDebugSessionStore } from '@/store/debug/use-debug-session-store'

async function takeOverTaskDebugSession(
  connection: NonNullable<ReturnType<typeof currentDebugConnection>>,
  setBusy: (busy: boolean) => void,
  setDelegated: (delegated: boolean) => void
): Promise<void> {
  setBusy(true)
  try {
    const { dispatchId } = await connection.taskControl({ kind: 'takeover' })
    setDelegated(Boolean(dispatchId))
  } catch (error) {
    useDebugSessionStore.setState({
      lastError: error instanceof Error ? error.message : String(error)
    })
  } finally {
    setBusy(false)
  }
}

export function DebugTaskTakeover() {
  const t = useTranslate()
  const session = useDebugSessionStore((state) => state.activeSessionId)
  const connection = session === null ? undefined : currentDebugConnection()
  const [delegated, setDelegated] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!connection) {
      return
    }
    let open = true
    void connection.taskControl({ kind: 'status' }).then(
      ({ dispatchId }) => {
        if (open) {
          setDelegated(Boolean(dispatchId))
        }
      },
      () => {
        if (open) {
          setDelegated(false)
        }
      }
    )
    return () => {
      open = false
    }
  }, [connection])
  if (!connection || !delegated) {
    return null
  }

  return (
    <Button
      variant="outline"
      size="xs"
      disabled={busy}
      onClick={() => void takeOverTaskDebugSession(connection, setBusy, setDelegated)}
    >
      {t('automations.pipeline.debug.takeover', 'Take over debugger')}
    </Button>
  )
}
