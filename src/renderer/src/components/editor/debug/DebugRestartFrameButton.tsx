import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TextTooltip } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { useDebugSessionStore } from '@/store/debug/use-debug-session-store'

export function DebugRestartFrameButton() {
  const t = useTranslate()
  const available = useDebugSessionStore(
    (state) =>
      state.status === 'stopped' &&
      state.activeFrameId !== null &&
      state.capabilities?.restartFrame === true
  )
  const restarting = useDebugSessionStore((state) => state.restartingFrame)
  const restart = useDebugSessionStore((state) => state.restartFrame)
  if (!available) {
    return null
  }
  const label = t('auto.components.editor.debug.restartFrameTitle', 'Restart Frame')
  return (
    <TextTooltip text={label}>
      <Button
        type="button"
        variant="ghost-muted"
        size="icon-xs"
        className="shrink-0"
        disabled={restarting}
        aria-label={label}
        onClick={restart}
      >
        <RotateCcw className="size-3.5" />
      </Button>
    </TextTooltip>
  )
}
