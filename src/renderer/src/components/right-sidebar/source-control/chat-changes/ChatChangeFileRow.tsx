import { memo, useCallback } from 'react'
import { ChevronRight, CornerDownLeft, ExternalLink } from 'lucide-react'
import { FileTypeIcon } from '@/components/icons/FileTypeIcon'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import type {
  NativeChatDiffTarget,
  NativeChatTurnDiffFile
} from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { NativeChatFileLinkContext } from '@/components/native-chat/links/actions/native-chat-file-link-context'
import { ActionButton } from '../listing/action-button'
import { DiffLineCounts } from '../listing/diff-line-counts'
import { SOURCE_CONTROL_ROW_ACTION_OVERLAY_CLASS } from '../listing/row-layout'
import { ChatChangeFileDiffBody } from './ChatChangeFileDiffBody'
import { formatChatChangeDisplayPath } from './chat-changes-projection'

export const ChatChangeFileRow = memo(function ChatChangeFileRow({
  file,
  rootPath,
  fileLinkContext,
  expanded,
  onToggle,
  onOpenFile,
  onReveal
}: {
  file: NativeChatTurnDiffFile
  rootPath: string | null
  fileLinkContext: NativeChatFileLinkContext | null
  expanded: boolean
  onToggle: (filePath: string) => void
  onOpenFile: (filePath: string) => void
  onReveal: (target: NativeChatDiffTarget) => void
}): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const display = formatChatChangeDisplayPath(file.path, rootPath)
  const latestEdit = file.edits.at(-1)
  const isDeleted = latestEdit?.call.name === 'Delete'
  const canOpen = fileLinkContext !== null && !isDeleted

  const handleToggle = useCallback(() => {
    onToggle(file.path)
  }, [file.path, onToggle])

  const handleOpenClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation()
      onOpenFile(file.path)
    },
    [file.path, onOpenFile]
  )

  const handleRevealClick = useCallback(
    (event: React.MouseEvent) => {
      event.stopPropagation()
      onReveal(file.target)
    },
    [file.target, onReveal]
  )

  return (
    <div data-testid="chat-change-file-row" data-chat-change-path={file.path}>
      <div className="group relative flex items-center gap-1 pr-3 transition-colors hover:bg-accent/40">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={expanded}
          title={display.relativePath}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-sm py-1 pl-2.5 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <ChevronRight
            aria-hidden="true"
            className={cn(
              'size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
              expanded && 'rotate-90'
            )}
          />
          <FileTypeIcon filePath={display.fileName} className="size-3.5 shrink-0" />
          <div className="min-w-0 flex-1 text-xs">
            <span className="block min-w-0 truncate">
              <span className="font-medium text-foreground">{display.fileName}</span>
              {display.dirPath ? (
                <span className="ml-1.5 text-2xs text-muted-foreground">{display.dirPath}</span>
              ) : null}
            </span>
          </div>
          <DiffLineCounts added={file.added} removed={file.removed} />
        </button>
        <div className={SOURCE_CONTROL_ROW_ACTION_OVERLAY_CLASS}>
          {canOpen ? (
            <ActionButton
              icon={ExternalLink}
              title={t('components.rightSidebar.chatChanges.openFile', 'Open file')}
              onClick={handleOpenClick}
            />
          ) : null}
          <ActionButton
            icon={CornerDownLeft}
            title={t('components.rightSidebar.chatChanges.revealInChat', 'Reveal in chat')}
            onClick={handleRevealClick}
          />
        </div>
      </div>
      {expanded ? (
        <ChatChangeFileDiffBody
          file={file}
          fileLinkContext={fileLinkContext}
          onOpenFile={onOpenFile}
          onReveal={onReveal}
        />
      ) : null}
    </div>
  )
})
