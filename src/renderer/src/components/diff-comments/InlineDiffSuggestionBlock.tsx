import { Check, Clipboard, Eye, Loader2, TriangleAlert } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { TextTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'

type ApplyState = 'idle' | 'applying' | 'applied' | 'failed'
type CopyState = 'idle' | 'copied' | 'failed'

function getDiffLineRows(lines: readonly string[]): { key: string; text: string }[] {
  const occurrences = new Map<string, number>()
  return lines.map((text) => {
    const occurrence = occurrences.get(text) ?? 0
    occurrences.set(text, occurrence + 1)
    return { key: `${text}\u0000${occurrence}`, text }
  })
}

export function InlineDiffSuggestionBlock({
  suggestion,
  before,
  onApplySuggestion,
  onLayoutChange,
  className
}: {
  suggestion: string
  before?: string[]
  onApplySuggestion?: (suggestion: string) => Promise<boolean>
  onLayoutChange?: () => void
  className?: string
}): React.JSX.Element {
  const t = useTranslate()
  const [showChanges, setShowChanges] = useState(true)
  const [copyState, setCopyState] = useState<CopyState>('idle')
  const [applyState, setApplyState] = useState<ApplyState>('idle')
  const blockRef = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    onLayoutChange?.()
  }, [onLayoutChange, showChanges, applyState])

  const copySuggestion = async (): Promise<void> => {
    try {
      await window.api.ui.writeClipboardText(suggestion)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  const applySuggestion = async (): Promise<void> => {
    if (!onApplySuggestion || applyState === 'applying') {
      return
    }
    setApplyState('applying')
    try {
      setApplyState((await onApplySuggestion(suggestion)) ? 'applied' : 'failed')
    } catch {
      setApplyState('failed')
    }
  }

  const suggestionLines = suggestion.length > 0 ? suggestion.split('\n') : []
  const beforeRows = before ? getDiffLineRows(before) : []
  const suggestionRows = getDiffLineRows(suggestionLines)
  return (
    <div
      ref={blockRef}
      className={cn(
        'my-2 min-w-0 overflow-hidden rounded-md border border-border/70 bg-background/45',
        className
      )}
    >
      <div className="flex min-h-8 flex-wrap items-center gap-1 border-b border-border/50 px-2 py-1">
        <span className="min-w-0 flex-1 break-words text-2xs font-medium text-muted-foreground">
          {t('diffComments.suggestion.title', 'Suggested change')}
        </span>
        <Button
          type="button"
          variant="ghost-muted"
          size="xs"
          data-suggestion-preview
          aria-pressed={!showChanges}
          onClick={() => setShowChanges((value) => !value)}
        >
          <Eye aria-hidden="true" />
          {showChanges
            ? t('diffComments.suggestion.previewResult', 'Preview result')
            : t('diffComments.suggestion.showChanges', 'Show changes')}
        </Button>
        <TextTooltip
          text={
            copyState === 'failed'
              ? t('diffComments.suggestion.copyFailed', 'Copy failed')
              : t('diffComments.suggestion.copy', 'Copy')
          }
        >
          <Button
            type="button"
            variant={copyState === 'failed' ? 'ghost-destructive' : 'ghost-muted'}
            size="xs"
            data-suggestion-copy
            aria-label={
              copyState === 'failed'
                ? t('diffComments.suggestion.copyFailed', 'Copy failed')
                : t('diffComments.suggestion.copy', 'Copy')
            }
            onClick={() => void copySuggestion()}
          >
            {copyState === 'copied' ? (
              <Check aria-hidden="true" />
            ) : copyState === 'failed' ? (
              <TriangleAlert aria-hidden="true" />
            ) : (
              <Clipboard aria-hidden="true" />
            )}
            {copyState === 'copied'
              ? t('diffComments.suggestion.copied', 'Copied')
              : t('diffComments.suggestion.copy', 'Copy')}
          </Button>
        </TextTooltip>
        {onApplySuggestion && (
          <Button
            type="button"
            size="xs"
            data-suggestion-apply
            disabled={applyState === 'applying' || applyState === 'applied'}
            onClick={() => void applySuggestion()}
          >
            {applyState === 'applying' ? (
              <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
            ) : applyState === 'applied' ? (
              <Check aria-hidden="true" />
            ) : null}
            {applyState === 'applying'
              ? t('diffComments.suggestion.applying', 'Applying…')
              : applyState === 'applied'
                ? t('diffComments.suggestion.applied', 'Applied')
                : t('diffComments.suggestion.apply', 'Apply')}
          </Button>
        )}
      </div>
      {applyState === 'failed' && (
        <p
          role="status"
          className="border-b border-border/50 px-2.5 py-1.5 text-2xs text-destructive"
        >
          {t('diffComments.suggestion.applyFailed', 'Could not apply this suggestion.')}
        </p>
      )}
      <div className="scrollbar-sleek max-h-64 overflow-auto py-1 font-mono text-xs leading-relaxed">
        {showChanges && beforeRows.length > 0 && (
          <div className="bg-[var(--diff-removed-background)] px-2.5 py-1 text-chat-diff-removed">
            {beforeRows.map((line) => (
              <div key={line.key} className="whitespace-pre-wrap break-words">
                <span aria-hidden="true" className="select-none opacity-70">
                  −
                </span>
                {line.text}
              </div>
            ))}
          </div>
        )}
        {suggestionRows.length > 0 ? (
          <div
            className={cn(showChanges && 'bg-[var(--diff-added-background)] text-chat-diff-added')}
          >
            {suggestionRows.map((line) => (
              <div key={line.key} className="whitespace-pre-wrap break-words px-2.5 py-1">
                {showChanges && (
                  <span aria-hidden="true" className="select-none opacity-70">
                    +
                  </span>
                )}
                {line.text || ' '}
              </div>
            ))}
          </div>
        ) : showChanges ? (
          <p className="px-2.5 py-1 text-muted-foreground">
            {t('diffComments.suggestion.deletesLines', 'Removes the selected lines.')}
          </p>
        ) : null}
      </div>
    </div>
  )
}
