import { useId, useState } from 'react'
import { ChevronRight, GitCompare, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { requestChatDiffReveal } from '@/store/native-chat/chat-turn-diffs-focus'
import { DiffLineCounts } from '../listing/diff-line-counts'
import type { ConcurrentFileOverlapSummary, OverlapTouch } from './concurrent-file-overlap-model'

function inspect(touch: OverlapTouch): void {
  requestChatDiffReveal(touch.tabId, touch.target, touch.latestTurnKey)
}

export function ConcurrentFileOverlapPanel({
  summary,
  getChatTitle,
  defaultOpen = false
}: {
  summary: ConcurrentFileOverlapSummary
  getChatTitle: (tabId: string) => string | null
  defaultOpen?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const contentId = useId()
  const [open, setOpen] = useState(defaultOpen)
  if (summary.files.length === 0) {
    return null
  }

  const sharedFiles = t(
    'components.rightSidebar.overlap.sharedFiles',
    '{{formatted}} shared files',
    {
      count: summary.files.length,
      formatted: summary.files.length.toLocaleString(intlLocale),
      defaultValue_one: '{{formatted}} shared file'
    }
  )
  const title = t('components.rightSidebar.overlap.summary', '{{files}} across {{chats}} chats', {
    files: sharedFiles,
    chats: summary.chatCount.toLocaleString(intlLocale)
  })
  const untitledChats = new Map<string, number>()
  const peerLabel = (peer: OverlapTouch): string => {
    const chatTitle = getChatTitle(peer.tabId)
    if (chatTitle) {
      return chatTitle
    }
    const key = peer.sessionId ?? peer.tabId
    const index = untitledChats.get(key) ?? untitledChats.size + 1
    untitledChats.set(key, index)
    return t('components.rightSidebar.overlap.chatNumber', 'Chat {{number}}', {
      number: index.toLocaleString(intlLocale)
    })
  }

  return (
    <section className="shrink-0 border-b border-border/60 bg-muted/30">
      <Button
        type="button"
        variant="ghost-inset"
        size="toolbar"
        className="h-auto min-h-8 w-full min-w-0 justify-start text-left"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight
          aria-hidden="true"
          className={cn(
            'size-3 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
            open && 'rotate-90'
          )}
        />
        <Layers aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-col gap-0.5 py-1.5">
          <span className="whitespace-normal text-xs font-medium tabular-nums">{title}</span>
          {!open ? (
            <span className="truncate text-2xs font-normal text-muted-foreground">
              {summary.files[0]?.displayPath}
            </span>
          ) : null}
        </span>
      </Button>
      <div id={contentId} hidden={!open}>
        {open ? (
          <ul className="max-h-72 divide-y divide-border/50 overflow-y-auto px-3 pb-1 scrollbar-sleek">
            {summary.files.map((file) => {
              const separator = file.displayPath.lastIndexOf('/')
              const filename = file.displayPath.slice(separator + 1)
              const directory = separator > 0 ? file.displayPath.slice(0, separator) : null
              return (
                <li key={file.canonicalPath} className="min-w-0 py-2">
                  <Button
                    type="button"
                    variant="ghost-inset"
                    size="xs-compact"
                    className="w-full min-w-0 justify-between text-left"
                    title={file.displayPath}
                    onClick={() => inspect(file.peerTouches[0]!)}
                  >
                    <span className="min-w-0 truncate font-medium">
                      {filename}
                      {directory ? (
                        <span className="ml-1.5 font-normal text-muted-foreground">
                          {directory}
                        </span>
                      ) : null}
                    </span>
                    {file.currentTabFile ? (
                      <span className="flex shrink-0 items-center gap-1.5 font-normal text-muted-foreground">
                        {t('components.rightSidebar.overlap.currentChat', 'This chat')}
                        <DiffLineCounts
                          added={file.currentTabFile.added}
                          removed={file.currentTabFile.removed}
                        />
                      </span>
                    ) : null}
                  </Button>
                  <div className="mt-1 space-y-0.5">
                    {file.peerTouches.map((peer) => {
                      const label = peerLabel(peer)
                      return (
                        <Button
                          key={peer.tabId}
                          type="button"
                          variant="ghost-inset"
                          size="xs"
                          className="w-full min-w-0 justify-start text-left"
                          title={label}
                          onClick={() => inspect(peer)}
                        >
                          <span className="min-w-0 truncate rounded-sm bg-muted/60 px-1.5 py-0.5 font-normal">
                            {label}
                          </span>
                          <DiffLineCounts added={peer.added} removed={peer.removed} />
                          <span className="ml-auto flex shrink-0 items-center gap-1 text-muted-foreground">
                            <GitCompare aria-hidden="true" className="size-3" />
                            {t('components.rightSidebar.overlap.inspectDiff', 'Diff')}
                          </span>
                        </Button>
                      )
                    })}
                  </div>
                </li>
              )
            })}
          </ul>
        ) : null}
      </div>
    </section>
  )
}
