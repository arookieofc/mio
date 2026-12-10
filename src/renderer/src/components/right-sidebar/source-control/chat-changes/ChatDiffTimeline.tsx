import { useLayoutEffect, useMemo, useRef } from 'react'
import { ChevronLeft, ChevronRight, CornerDownLeft, ExternalLink } from 'lucide-react'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { motionSafeScrollBehavior } from '@/hooks/theme/usePrefersReducedMotion'
import type {
  NativeChatDiffTarget,
  NativeChatTurnDiffFile
} from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import { formatChatChangeDisplayPath } from './chat-changes-projection'
import { ChatDiffTimelineChart } from './chat-diff-timeline-chart'
import type { ChatDiffTimeline as ChatDiffTimelineData } from './chat-diff-timeline-model'

const MAX_TURN_FILES = 4
const CHIP_VISIBLE_GAP = 4

function DiffLineTotals({
  added,
  removed,
  className
}: {
  added: number
  removed: number
  className?: string
}): React.JSX.Element {
  return (
    <span className={cn('shrink-0 tabular-nums', className)}>
      <span style={{ color: 'var(--diff-added)' }}>+{added}</span>{' '}
      <span style={{ color: 'var(--diff-removed)' }}>-{removed}</span>
    </span>
  )
}

function TurnFileRow({
  file,
  rootPath,
  maxChurn,
  canOpen,
  onReveal,
  onOpenFile
}: {
  file: NativeChatTurnDiffFile
  rootPath: string | null
  maxChurn: number
  canOpen: boolean
  onReveal: (target: NativeChatDiffTarget) => void
  onOpenFile: (filePath: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const display = useMemo(
    () => formatChatChangeDisplayPath(file.path, rootPath),
    [file.path, rootPath]
  )
  const isDeleted = file.edits.at(-1)?.call.name === 'Delete'
  const addedPercent = (file.added / maxChurn) * 100
  const removedPercent = (file.removed / maxChurn) * 100

  return (
    <div className="rounded-sm px-1 py-0.5 transition-colors hover:bg-accent/40 motion-reduce:transition-none">
      <div className="flex min-w-0 items-center gap-1.5">
        <FileTypeIcon filePath={display.fileName} className="size-3.5 shrink-0" />
        <button
          type="button"
          onClick={() => onReveal(file.target)}
          title={display.relativePath}
          aria-label={t(
            'components.rightSidebar.chatChanges.timelineRevealFile',
            'Reveal {{file}} in chat',
            { file: display.relativePath }
          )}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span className="block min-w-0 flex-1 truncate text-2xs">
            <span className="font-medium text-foreground">{display.fileName}</span>
            {display.dirPath ? (
              <span className="ml-1.5 text-3xs text-muted-foreground">{display.dirPath}</span>
            ) : null}
          </span>
          <DiffLineTotals added={file.added} removed={file.removed} className="text-3xs" />
        </button>
        {canOpen && !isDeleted ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost-muted"
                size="icon-xs"
                className="size-5 shrink-0"
                aria-label={t('components.rightSidebar.chatChanges.openFile', 'Open file')}
                onClick={() => onOpenFile(file.path)}
              >
                <ExternalLink className="size-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {t('components.rightSidebar.chatChanges.openFile', 'Open file')}
            </TooltipContent>
          </Tooltip>
        ) : (
          <CornerDownLeft aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
        )}
      </div>
      <div
        className="mt-0.5 flex h-1 w-full overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        <span
          className="h-full bg-[var(--diff-added)] opacity-70"
          style={{ width: `${addedPercent}%` }}
        />
        <span
          className="h-full bg-[var(--diff-removed)] opacity-70"
          style={{ width: `${removedPercent}%` }}
        />
      </div>
    </div>
  )
}

export function ChatDiffTimeline({
  timeline,
  rootPath,
  selectedTurnKey,
  canOpenFiles,
  onSelectTurn,
  onReveal,
  onOpenFile
}: {
  timeline: ChatDiffTimelineData
  rootPath: string | null
  selectedTurnKey: string | null
  canOpenFiles: boolean
  onSelectTurn: (turnKey: string) => void
  onReveal: (target: NativeChatDiffTarget, turnKey: string) => void
  onOpenFile: (filePath: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const chipStripRef = useRef<HTMLDivElement>(null)
  const selectedIndex = timeline.steps.findIndex((step) => step.turnKey === selectedTurnKey)
  const activeStep = selectedIndex === -1 ? undefined : timeline.steps[selectedIndex]
  const topFiles = useMemo(() => {
    if (!activeStep) {
      return []
    }
    return [...activeStep.files]
      .sort(
        (left, right) =>
          right.added + right.removed - (left.added + left.removed) ||
          left.path.localeCompare(right.path)
      )
      .slice(0, MAX_TURN_FILES)
  }, [activeStep])
  const turnMaxChurn = Math.max(1, ...topFiles.map((file) => file.added + file.removed))

  // Why layout: the active chip sits mostly off-screen on open, so clipping must never paint.
  useLayoutEffect(() => {
    const strip = chipStripRef.current
    if (!strip || !selectedTurnKey) {
      return
    }
    const chip = Array.from(strip.querySelectorAll<HTMLElement>('[data-timeline-turn-key]')).find(
      (element) => element.dataset.timelineTurnKey === selectedTurnKey
    )
    if (!chip) {
      return
    }
    const chipRect = chip.getBoundingClientRect()
    const stripRect = strip.getBoundingClientRect()
    const insetRight = stripRect.right - CHIP_VISIBLE_GAP
    const insetLeft = stripRect.left + CHIP_VISIBLE_GAP
    const delta =
      chipRect.right > insetRight
        ? chipRect.right - insetRight
        : chipRect.left < insetLeft
          ? chipRect.left - insetLeft
          : 0
    if (delta !== 0) {
      strip.scrollBy({ left: delta, behavior: motionSafeScrollBehavior() })
    }
  }, [selectedTurnKey])

  if (timeline.steps.length === 0) {
    return null
  }

  const stepBy = (delta: -1 | 1): void => {
    const target = timeline.steps[selectedIndex + delta]
    if (target) {
      onSelectTurn(target.turnKey)
    }
  }

  return (
    <section
      aria-label={t('components.rightSidebar.chatChanges.timelineLabel', 'Turn timeline')}
      className="flex min-w-0 flex-col gap-1.5 border-b border-border/60 px-3 pb-2 pt-2"
      data-testid="chat-diff-timeline"
    >
      <div className="flex min-w-0 items-center gap-1">
        <span
          className="min-w-0 flex-1 truncate text-2xs font-medium text-muted-foreground"
          title={t(
            'components.rightSidebar.chatChanges.timelineTitle',
            'Turn timeline · cumulative churn'
          )}
        >
          {t(
            'components.rightSidebar.chatChanges.timelineTitle',
            'Turn timeline · cumulative churn'
          )}
        </span>
        <DiffLineTotals
          added={timeline.totalAdded}
          removed={timeline.totalRemoved}
          className="text-2xs"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-6 shrink-0"
          disabled={selectedIndex <= 0}
          aria-label={t('components.rightSidebar.chatChanges.previousTurn', 'Previous turn')}
          onClick={() => stepBy(-1)}
        >
          <ChevronLeft className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="size-6 shrink-0"
          disabled={selectedIndex === -1 || selectedIndex >= timeline.steps.length - 1}
          aria-label={t('components.rightSidebar.chatChanges.nextTurn', 'Next turn')}
          onClick={() => stepBy(1)}
        >
          <ChevronRight className="size-3.5" />
        </Button>
      </div>

      <div className="rounded-lg border border-border/50 bg-muted/25 px-2.5 py-2">
        <div className="mb-1 flex items-center gap-2 text-3xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--diff-added)]" />
            {t('components.rightSidebar.chatChanges.timelineAdded', 'Added lines')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--diff-removed)]" />
            {t('components.rightSidebar.chatChanges.timelineRemoved', 'Removed lines')}
          </span>
        </div>
        <ChatDiffTimelineChart steps={timeline.steps} selectedIndex={selectedIndex} />
      </div>

      <div
        ref={chipStripRef}
        role="group"
        aria-label={t('components.rightSidebar.chatChanges.timelineTurns', 'Turns')}
        className="scrollbar-sleek flex items-center gap-0.5 overflow-x-auto rounded-lg border border-border/40 bg-muted/60 p-0.5"
      >
        {timeline.steps.map((step) => {
          const active = step.turnKey === selectedTurnKey
          return (
            <button
              key={step.turnKey}
              type="button"
              data-timeline-turn-key={step.turnKey}
              aria-pressed={active}
              aria-label={t(
                'components.rightSidebar.chatChanges.timelineTurnChip',
                'Turn {{number}}, +{{added}} added, -{{removed}} removed',
                { number: step.turnNumber, added: step.added, removed: step.removed }
              )}
              onClick={() => onSelectTurn(step.turnKey)}
              className={cn(
                'flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-3xs transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring motion-reduce:transition-none',
                active
                  ? 'bg-background font-medium text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span className="font-mono font-medium tabular-nums">T{step.turnNumber}</span>
              <DiffLineTotals added={step.added} removed={step.removed} />
            </button>
          )
        })}
      </div>

      {activeStep ? (
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 items-baseline gap-1.5">
            <span
              className="min-w-0 flex-1 truncate text-2xs text-muted-foreground"
              title={activeStep.promptPreview}
            >
              {t('components.rightSidebar.chatChanges.turnNumber', 'Turn {{number}}', {
                number: activeStep.turnNumber
              })}
              {activeStep.promptPreview ? ` · ${activeStep.promptPreview}` : ''}
            </span>
            {activeStep.files.length > topFiles.length ? (
              <span className="shrink-0 text-3xs text-muted-foreground">
                {t(
                  'components.rightSidebar.chatChanges.timelineMoreFiles',
                  '{{count}} more files',
                  { count: activeStep.files.length - topFiles.length }
                )}
              </span>
            ) : null}
          </div>
          {topFiles.map((file) => (
            <TurnFileRow
              key={`${activeStep.turnKey}:${file.path}`}
              file={file}
              rootPath={rootPath}
              maxChurn={turnMaxChurn}
              canOpen={canOpenFiles}
              onReveal={(target) => onReveal(target, activeStep.turnKey)}
              onOpenFile={onOpenFile}
            />
          ))}
        </div>
      ) : null}
    </section>
  )
}
