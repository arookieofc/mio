import { useTranslate } from '@/i18n/use-translate'

export function DebugTemporaryBreakpointToggle({
  temporary,
  logMessage,
  onToggle
}: {
  temporary: boolean
  logMessage?: string | null
  onToggle: (temporary: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  const isLogpoint = Boolean(logMessage?.trim())
  return (
    <label className="flex items-center gap-2 text-xs text-foreground has-disabled:text-muted-foreground">
      <input
        type="checkbox"
        checked={temporary && !isLogpoint}
        disabled={isLogpoint}
        onChange={(event) => onToggle(event.target.checked)}
        className="size-3.5"
      />
      <span>
        {t('auto.components.editor.debug.breakpointRemoveAfterHitLabel', 'Remove after hit')}
      </span>
    </label>
  )
}
