import {
  DebugBreakpointConditionFields,
  useDebugBreakpointConditions
} from './DebugBreakpointConditionFields'
import { DebugTemporaryBreakpointToggle } from './DebugTemporaryBreakpointToggle'
import { Button } from '../../ui/button'
import { Popover, PopoverAnchor, PopoverContent } from '../../ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { isImeOwnedKeyboardEvent } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { useDebugSessionStore } from '@/store/debug/use-debug-session-store'
import { TextTooltip } from '@/components/ui/tooltip'

export function DebugBreakpointPopover({
  filePath,
  fileKey,
  line,
  x,
  y,
  focusLog = false,
  onClose
}: {
  filePath: string
  fileKey: string
  line: number
  x: number
  y: number
  focusLog?: boolean
  onClose: () => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const bp = useDebugSessionStore((s) => s.breakpointsByFile[fileKey]?.find((b) => b.line === line))
  const bpState = useDebugSessionStore((s) =>
    s.breakpointStatesByFile[fileKey]?.find((st) => st.line === line)
  )
  const status = useDebugSessionStore((s) => s.status)
  const updateBreakpoint = useDebugSessionStore((s) => s.updateBreakpoint)
  const removeBreakpoint = useDebugSessionStore((s) => s.removeBreakpoint)

  const draft = useDebugBreakpointConditions(bp)

  if (!bp) {
    return null
  }

  const fileName = filePath.split(/[\\/]/).at(-1) || filePath
  const isActive = status === 'starting' || status === 'running' || status === 'stopped'

  const commitDraft = (): void => {
    void updateBreakpoint(filePath, line, draft.readPatch(), fileKey)
  }

  const commitAndClose = (): void => {
    commitDraft()
    onClose()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (isImeOwnedKeyboardEvent(e)) {
      return
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      commitAndClose()
    }
  }

  return (
    <Popover
      open
      onOpenChange={(open) => {
        if (!open) {
          commitAndClose()
        }
      }}
    >
      <PopoverAnchor asChild>
        <span
          aria-hidden="true"
          style={{ left: x, top: y }}
          className="pointer-events-none fixed size-px"
        />
      </PopoverAnchor>
      <PopoverContent align="start" sideOffset={6} className="w-80">
        <div className="space-y-2.5 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono font-medium text-foreground">
              {fileName}:{line}
            </span>
            {isActive && bpState ? (
              <TextTooltip text={bpState.message ?? undefined}>
                <span
                  className={
                    bpState.verified
                      ? 'shrink-0 text-[10px] text-status-success'
                      : 'shrink-0 text-[10px] text-muted-foreground'
                  }
                >
                  {bpState.verified
                    ? t('auto.components.editor.debug.breakpointVerifiedLabel', 'Verified')
                    : t('auto.components.editor.debug.breakpointUnverifiedLabel', 'Unverified')}
                </span>
              </TextTooltip>
            ) : null}
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={bp.enabled}
              onChange={(e) =>
                void updateBreakpoint(filePath, line, { enabled: e.target.checked }, fileKey)
              }
              className="size-3.5"
            />
            <span>{t('auto.components.editor.debug.breakpointEnabledLabel', 'Enabled')}</span>
          </label>

          <DebugTemporaryBreakpointToggle
            temporary={bp.temporary === true}
            logMessage={bp.logMessage}
            onToggle={(temporary) => void updateBreakpoint(filePath, line, { temporary }, fileKey)}
          />

          <DebugBreakpointConditionFields
            draft={draft}
            onBlur={commitDraft}
            onKeyDown={handleKeyDown}
            focusField={focusLog ? 'logMessage' : 'condition'}
          />

          <div className="flex items-center justify-end gap-1.5 pt-1">
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => {
                void removeBreakpoint(filePath, line, fileKey)
                onClose()
              }}
            >
              {t('auto.components.editor.debug.removeAction', 'Remove')}
            </Button>
            <Button type="button" size="xs" variant="outline" onClick={commitAndClose}>
              {t('auto.components.editor.debug.doneAction', 'Done')}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
