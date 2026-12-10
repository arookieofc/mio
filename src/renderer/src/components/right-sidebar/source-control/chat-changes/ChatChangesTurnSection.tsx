import { useCallback } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import type { NativeChatDiffTarget } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { ChatTurnDiffSessionRecord } from '@/store/native-chat/chat-turn-diffs-store'
import { DiffLineCounts } from '../listing/diff-line-counts'
import { ChatChangeFileRow } from './ChatChangeFileRow'
import type { filterChatChangeFiles } from './chat-changes-projection'

export function formatChatTurnLabel(
  t: ReturnType<typeof useTranslate>,
  turnNumber: number,
  promptPreview?: string
): string {
  const base = t('components.rightSidebar.chatChanges.turnNumber', 'Turn {{number}}', {
    number: turnNumber
  })
  return promptPreview ? `${base} · ${promptPreview}` : base
}

/** Renders one collapsible turn section inside the by-turn chat changes view. */
export function ChatChangesTurnSection({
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
  const label = formatChatTurnLabel(t, turnNumber, promptPreview)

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
