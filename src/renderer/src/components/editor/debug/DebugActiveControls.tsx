import { ArrowDownToLine, ArrowUpFromLine, CornerDownRight, SkipForward } from 'lucide-react'
import { Button } from '../../ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { useDebugSessionStore } from '@/store/debug/use-debug-session-store'

export function DebugActiveControls({
  onSmartStepInto
}: {
  onSmartStepInto: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const sessions = useDebugSessionStore((s) => s.sessionsById)
  const activeSessionId = useDebugSessionStore((s) => s.activeSessionId)
  const status = useDebugSessionStore((s) => s.status)
  const restartingFrame = useDebugSessionStore((s) => s.restartingFrame)
  const capabilities = useDebugSessionStore((s) => s.capabilities)
  const selectSession = useDebugSessionStore((s) => s.selectSession)
  const onStepOver = useDebugSessionStore((s) => s.stepOver)
  const onStepInto = useDebugSessionStore((s) => s.stepInto)
  const onStepOut = useDebugSessionStore((s) => s.stepOut)
  if (status !== 'starting' && status !== 'running' && status !== 'stopped') {
    return null
  }

  const sessionsList = Object.values(sessions)
  const isStopped = status === 'stopped' && !restartingFrame
  return (
    <div className="flex min-w-0 items-center gap-1">
      {sessionsList.length > 1 ? (
        <select
          aria-label={t('auto.components.editor.debug.sessionSelect', 'Debug Session')}
          value={activeSessionId ?? ''}
          onChange={(event) => void selectSession(Number(event.target.value))}
          className="h-6 min-w-0 max-w-40 rounded border border-input bg-background px-1.5 text-2xs text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {sessionsList.map((session) => (
            <option key={session.id} value={session.id}>
              {session.parent ? `↳ ${session.name}` : session.name}
            </option>
          ))}
        </select>
      ) : null}
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        disabled={!isStopped}
        aria-label={t('auto.components.editor.debug.stepOverTitle', 'Step Over')}
        title={t('auto.components.editor.debug.stepOverTitle', 'Step Over')}
        onClick={onStepOver}
      >
        <SkipForward className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        disabled={!isStopped}
        aria-label={t('auto.components.editor.debug.stepIntoTitle', 'Step Into')}
        title={t('auto.components.editor.debug.stepIntoTitle', 'Step Into')}
        onClick={onStepInto}
      >
        <ArrowDownToLine className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        disabled={!isStopped || !capabilities?.stepInTargets}
        aria-label={t('auto.components.editor.debug.smartStepIntoTitle', 'Smart Step Into')}
        title={t('auto.components.editor.debug.smartStepIntoTitle', 'Smart Step Into')}
        onClick={onSmartStepInto}
      >
        <CornerDownRight className="size-3.5" />
      </Button>
      <Button
        type="button"
        size="icon-xs"
        variant="ghost"
        disabled={!isStopped}
        aria-label={t('auto.components.editor.debug.stepOutTitle', 'Step Out')}
        title={t('auto.components.editor.debug.stepOutTitle', 'Step Out')}
        onClick={onStepOut}
      >
        <ArrowUpFromLine className="size-3.5" />
      </Button>
    </div>
  )
}
