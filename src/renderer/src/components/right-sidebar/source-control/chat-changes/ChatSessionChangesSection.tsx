import { useCallback, useEffect, useRef } from 'react'
import { ChevronLeft, ChevronRight, MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { motionSafeScrollBehavior } from '@/hooks/theme/usePrefersReducedMotion'
import type { NativeChatDiffTarget } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { ChatTurnDiffSessionRecord } from '@/store/native-chat/chat-turn-diffs-store'
import { DiffLineCounts } from '../listing/diff-line-counts'
import { SourceControlFilterRow, SourceControlFilterToggle } from '../panel/file-filter-controls'
import { ChatChangeFileRow } from './ChatChangeFileRow'
import type { filterChatChangeFiles } from './chat-changes-projection'
import { ChatDiffTimeline } from './ChatDiffTimeline'

import { useChatChangesView } from './use-chat-changes-view'
function turnLabel(
  t: ReturnType<typeof useTranslate>,
  turnNumber: number,
  promptPreview?: string
): string {
  const base = t('components.rightSidebar.chatChanges.turnNumber', 'Turn {{number}}', {
    number: turnNumber
  })
  return promptPreview ? `${base} · ${promptPreview}` : base
}

function TurnSection({
  turnKey,
  turnNumber,
  promptPreview,
  files,
  added,
  removed,
  rootPath,
  fileLinkContext,
  isOpen,
  expandedFiles,
  onToggleSection,
  onToggleFile,
  onOpenFile,
  onReveal
}: {
  turnKey: string
  turnNumber: number
  promptPreview?: string
  files: readonly ReturnType<typeof filterChatChangeFiles>[number][]
  added: number
  removed: number
  rootPath: string | null
  fileLinkContext: ChatTurnDiffSessionRecord['fileLinkContext']
  isOpen: boolean
  expandedFiles: ReadonlySet<string>
  onToggleSection: (turnKey: string) => void
  onToggleFile: (expandKey: string) => void
  onOpenFile: (filePath: string) => void
  onReveal: (target: NativeChatDiffTarget, turnKey: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = turnLabel(t, turnNumber, promptPreview)

  const handleToggleFile = useCallback(
    (filePath: string) => {
      onToggleFile(`${turnKey}\0${filePath}`)
    },
    [onToggleFile, turnKey]
  )

  const handleReveal = useCallback(
    (target: NativeChatDiffTarget) => {
      onReveal(target, turnKey)
    },
    [onReveal, turnKey]
  )

  return (
    <section data-testid="chat-changes-turn-section" data-turn-key={turnKey}>
      <button
        type="button"
        onClick={() => onToggleSection(turnKey)}
        aria-expanded={isOpen}
        title={label}
        className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 bg-muted/30 px-3 py-1.5 text-left transition-colors hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        <ChevronRight
          aria-hidden="true"
          className={cn(
            'size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
            isOpen && 'rotate-90'
          )}
        />
        <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground">{label}</span>
        <span className="shrink-0 text-2xs tabular-nums text-muted-foreground">{files.length}</span>
        <DiffLineCounts added={added} removed={removed} />
      </button>
      {isOpen ? (
        <div className="py-0.5">
          {files.map((file) => (
            <ChatChangeFileRow
              key={file.path}
              file={file}
              rootPath={rootPath}
              fileLinkContext={fileLinkContext}
              expanded={expandedFiles.has(`${turnKey}\0${file.path}`)}
              onToggle={handleToggleFile}
              onOpenFile={onOpenFile}
              onReveal={handleReveal}
            />
          ))}
        </div>
      ) : null}
    </section>
  )
}

export function ChatSessionChangesSection(props: Parameters<typeof useChatChangesView>[0]) {
  const t = useTranslate()
  const {
    record,
    hasChatTab,
    inlineFilterExpanded,
    setInlineFilterExpanded,
    filterQuery,
    handleFilterChange,
    viewMode,
    expandedFiles,
    toggleFile,
    foldOverrides,
    defaultOpenTurnKey,
    toggleTurnSection,
    rootPath,
    fileLinkContext,
    activeTurnKey,
    activeTurnIndex,
    activeTurnMeta,
    currentTurnFiles,
    sessionFiles,
    byTurnSections,
    timeline,
    timelineSelection,
    timelineSelectedTurnKey,
    handleTimelineSelect,
    handleOpenFile,
    handleReveal,
    selectMode,
    stepTurn,
    handleToggleCurrentTurnFile,
    handleRevealCurrentTurn,
    handleToggleSessionFile,
    handleRevealSession,
    resolvedChatTitle,
    normalizedFilter,
    hasAnyChanges,
    modeItems,
    emptyHint,
    showInlineFilter
  } = useChatChangesView(props)
  const byTurnListRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const turnKey = timelineSelection.turnKey
    const section = turnKey
      ? byTurnListRef.current?.querySelector<HTMLElement>(
          `[data-turn-key="${CSS.escape(turnKey)}"]`
        )
      : null
    if (!section) {
      return
    }
    if (timelineSelection.focusSection) {
      section.scrollIntoView({ block: 'nearest', behavior: motionSafeScrollBehavior() })
      section.querySelector<HTMLElement>('button[aria-expanded]')?.focus({ preventScroll: true })
    }
  }, [timelineSelection])

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="chat-session-changes">
      <div
        className="flex flex-col gap-1.5 border-b border-border/70 px-3 py-2"
        data-testid="chat-session-changes-header"
      >
        {showInlineFilter && inlineFilterExpanded ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <SourceControlFilterRow
              filterQuery={filterQuery}
              filterExpanded={inlineFilterExpanded}
              onFilterQueryChange={handleFilterChange}
              onFilterExpandedChange={setInlineFilterExpanded}
            />
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5">
            <MessageSquare aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span
              className="min-w-0 flex-1 truncate text-xs font-medium text-foreground"
              title={resolvedChatTitle}
            >
              {resolvedChatTitle}
            </span>
            {record && record.sessionSummary.fileCount > 0 ? (
              <DiffLineCounts
                added={record.sessionSummary.added}
                removed={record.sessionSummary.removed}
              />
            ) : null}
            {showInlineFilter ? (
              <SourceControlFilterToggle
                filterQuery={filterQuery}
                filterExpanded={inlineFilterExpanded}
                onFilterExpandedChange={setInlineFilterExpanded}
                embedded={false}
                className="size-5"
              />
            ) : null}
          </div>
        )}

        <div
          role="tablist"
          aria-label={t('components.rightSidebar.chatChanges.viewModeLabel', 'Chat changes view')}
          className="grid grid-cols-3 gap-0.5 rounded-md bg-muted/60 p-0.5"
        >
          {modeItems.map((item) => {
            const active = viewMode === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`chat-changes-mode-${item.id}`}
                onClick={() => selectMode(item.id)}
                className={cn(
                  'min-w-0 cursor-pointer truncate rounded-sm px-1.5 py-0.5 text-2xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  active
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {item.label}
              </button>
            )
          })}
        </div>
      </div>

      {!hasChatTab && !hasAnyChanges ? (
        <div className="flex flex-1 items-center justify-center px-4 py-8 text-center text-xs text-muted-foreground">
          {emptyHint ??
            t(
              'components.rightSidebar.chatChanges.noChatSession',
              'Open a chat tab to see files it changed.'
            )}
        </div>
      ) : !hasAnyChanges ? (
        <div className="flex flex-1 items-center justify-center px-4 py-8 text-center text-xs text-muted-foreground">
          {t(
            'components.rightSidebar.chatChanges.noChangesYet',
            'No file changes in this chat yet.'
          )}
        </div>
      ) : viewMode === 'current-turn' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          {record && record.turnOrder.length > 1 && activeTurnMeta ? (
            <div className="flex min-w-0 items-center gap-1 border-b border-border/60 px-3 py-1 text-2xs text-muted-foreground">
              <span className="min-w-0 flex-1 truncate" title={activeTurnMeta.promptPreview}>
                {turnLabel(t, activeTurnMeta.turnNumber, activeTurnMeta.promptPreview)}
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-5 shrink-0"
                    disabled={activeTurnIndex <= 0}
                    aria-label={t(
                      'components.rightSidebar.chatChanges.previousTurn',
                      'Previous turn'
                    )}
                    onClick={() => stepTurn(-1)}
                  >
                    <ChevronLeft className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {t('components.rightSidebar.chatChanges.previousTurn', 'Previous turn')}
                </TooltipContent>
              </Tooltip>
              <span className="shrink-0 tabular-nums">
                {activeTurnIndex + 1}/{record.turnOrder.length}
              </span>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-5 shrink-0"
                    disabled={activeTurnIndex < 0 || activeTurnIndex >= record.turnOrder.length - 1}
                    aria-label={t('components.rightSidebar.chatChanges.nextTurn', 'Next turn')}
                    onClick={() => stepTurn(1)}
                  >
                    <ChevronRight className="size-3.5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {t('components.rightSidebar.chatChanges.nextTurn', 'Next turn')}
                </TooltipContent>
              </Tooltip>
            </div>
          ) : null}

          {currentTurnFiles.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs text-muted-foreground">
              {normalizedFilter
                ? t('components.rightSidebar.chatChanges.noMatchingFiles', 'No matching files.')
                : t(
                    'components.rightSidebar.chatChanges.noChangesInTurn',
                    'No file changes in this turn.'
                  )}
            </div>
          ) : (
            <div className="py-1">
              {currentTurnFiles.map((file) => (
                <ChatChangeFileRow
                  key={`${activeTurnKey}:${file.path}`}
                  file={file}
                  rootPath={rootPath}
                  fileLinkContext={fileLinkContext}
                  expanded={
                    activeTurnKey !== null && expandedFiles.has(`${activeTurnKey}\0${file.path}`)
                  }
                  onToggle={handleToggleCurrentTurnFile}
                  onOpenFile={handleOpenFile}
                  onReveal={handleRevealCurrentTurn}
                />
              ))}
            </div>
          )}
        </div>
      ) : viewMode === 'by-turn' ? (
        byTurnSections.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-muted-foreground">
            {t('components.rightSidebar.chatChanges.noMatchingFiles', 'No matching files.')}
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            {record && record.turnOrder.length > 0 ? (
              <ChatDiffTimeline
                timeline={timeline}
                rootPath={rootPath}
                selectedTurnKey={timelineSelectedTurnKey}
                canOpenFiles={fileLinkContext !== null}
                onSelectTurn={handleTimelineSelect}
                onReveal={handleReveal}
                onOpenFile={handleOpenFile}
              />
            ) : null}
            <div ref={byTurnListRef} className="divide-y divide-border/50">
              {byTurnSections.map((section) => {
                const isOpen =
                  Boolean(normalizedFilter) ||
                  (foldOverrides.get(section.turnKey) ?? section.turnKey === defaultOpenTurnKey)
                return (
                  <TurnSection
                    key={section.turnKey}
                    turnKey={section.turnKey}
                    turnNumber={section.turnNumber}
                    promptPreview={section.promptPreview}
                    files={section.files}
                    added={section.added}
                    removed={section.removed}
                    rootPath={rootPath}
                    fileLinkContext={fileLinkContext}
                    isOpen={isOpen}
                    expandedFiles={expandedFiles}
                    onToggleSection={toggleTurnSection}
                    onToggleFile={toggleFile}
                    onOpenFile={handleOpenFile}
                    onReveal={handleReveal}
                  />
                )
              })}
            </div>
          </div>
        )
      ) : sessionFiles.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-muted-foreground">
          {t('components.rightSidebar.chatChanges.noMatchingFiles', 'No matching files.')}
        </div>
      ) : (
        <div className="py-1">
          {sessionFiles.map((file) => (
            <ChatChangeFileRow
              key={file.path}
              file={file}
              rootPath={rootPath}
              fileLinkContext={fileLinkContext}
              expanded={expandedFiles.has(`session\0${file.path}`)}
              onToggle={handleToggleSessionFile}
              onOpenFile={handleOpenFile}
              onReveal={handleRevealSession}
            />
          ))}
        </div>
      )}
    </div>
  )
}
