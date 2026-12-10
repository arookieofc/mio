import { runWithFinally } from '@/lib/run-with-finally'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { WorkspaceFileIcon } from '@/components/WorkspaceFileIcon'
import { Button } from '@/components/ui/button'
import { TextTooltip } from '@/components/ui/tooltip'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  EMPTY_BOOKMARKS,
  isLineBookmark,
  loadEditorBookmarks,
  updateEditorBookmarks,
  useEditorBookmarks,
  type WorkspaceBookmark
} from '@/store/editor-bookmarks'
import { openEditorBookmark } from '@/lib/editor/bookmarks/editor-bookmark-navigation'
import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { compareFileNames } from '../../../../../shared/file-listing/file-name-sort'

function bookmarkLine(bookmark: WorkspaceBookmark): number {
  return isLineBookmark(bookmark) ? bookmark.anchor.line : 0
}

export default function EditorBookmarksDialog() {
  const t = useTranslate()
  const data = useAppStore((state) => state.modalData)
  const close = useAppStore((state) => state.closeModal)
  const scope = typeof data.scope === 'string' ? data.scope : ''
  const root = typeof data.root === 'string' ? data.root : ''
  const entries = useEditorBookmarks((state) => state.byScope.get(scope) ?? EMPTY_BOOKMARKS)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadEditorBookmarks(scope)
  }, [scope])

  async function jump(bookmark: WorkspaceBookmark) {
    const stillRequested = () => {
      const state = useAppStore.getState()
      return state.activeModal === 'editor-bookmarks' && state.modalData === data
    }
    setBusyId(bookmark.id)
    setError(null)
    await runWithFinally(
      async () => {
        try {
          await openEditorBookmark(scope, bookmark, stillRequested)
        } catch (reason) {
          if (stillRequested()) {
            setError(reason instanceof Error ? reason.message : String(reason))
          }
        }
      },
      () => {
        if (stillRequested()) {
          setBusyId(null)
        }
      }
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent size="list" showCloseButton phoneSheet scrollable>
        <DialogHeader>
          <DialogTitle>{t('editorBookmarks.title', 'Bookmarks')}</DialogTitle>
          <DialogDescription className="sr-only">
            {t('editorBookmarks.description', 'Saved files, folders, and lines in this workspace.')}
          </DialogDescription>
        </DialogHeader>
        {entries.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">
            {t('editorBookmarks.empty', 'Choose Add Bookmark in the Explorer or source editor.')}
          </p>
        ) : (
          <ul className="scrollbar-sleek max-h-72 overflow-y-auto" aria-busy={busyId !== null}>
            {[...entries]
              .sort((a, b) => compareFileNames(a.path, b.path) || bookmarkLine(a) - bookmarkLine(b))
              .map((bookmark) => {
                const path = relativePathInsideRoot(root, bookmark.path) ?? bookmark.path
                const line = bookmarkLine(bookmark)
                const location = line ? `${path}:${line}` : path
                const remove = t(
                  'editorBookmarks.removeLocation',
                  'Remove bookmark at {{location}}',
                  { location }
                )
                return (
                  <li key={bookmark.id} className="flex min-w-0 items-center gap-1">
                    <Button
                      variant="ghost"
                      className="min-w-0 flex-1 justify-start"
                      disabled={busyId !== null}
                      onClick={() => void jump(bookmark)}
                    >
                      <WorkspaceFileIcon
                        path={path}
                        directory={!isLineBookmark(bookmark) && bookmark.kind === 'folder'}
                      />
                      <span className="truncate font-mono text-xs">{location}</span>
                    </Button>
                    <TextTooltip text={remove}>
                      <Button
                        variant="ghost-muted"
                        size="icon-xs"
                        type="button"
                        aria-label={remove}
                        disabled={busyId !== null}
                        onClick={() => {
                          updateEditorBookmarks(scope, (marks) =>
                            marks.filter((mark) => mark.id !== bookmark.id)
                          )
                          setError(null)
                        }}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </TextTooltip>
                  </li>
                )
              })}
          </ul>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
