import { runWithFinally } from '@/lib/run-with-finally'
import { useEffect, useId, useRef, useState, type JSX } from 'react'
import { ArrowUp, ChevronRight, LoaderCircle } from 'lucide-react'
import { WorkspaceFileIcon } from '@/components/WorkspaceFileIcon'
import { useConfirmationDialog } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { TextTooltip } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import {
  parseMoveDestination,
  type ExplorerTransferRequest
} from './file-explorer-transfer-destination'

type FolderPage = Awaited<ReturnType<ExplorerTransferRequest['readFolders']>>

function MoveFolderBrowser({
  request,
  folder,
  disabled,
  onNavigate
}: {
  request: ExplorerTransferRequest
  folder: string
  disabled: boolean
  onNavigate: (folder: string) => void
}): JSX.Element {
  const t = useTranslate()
  const [page, setPage] = useState<FolderPage | null>(null)
  const [error, setError] = useState(false)
  const [pending, setPending] = useState(true)
  const live = useRef(false)
  useEffect(() => {
    live.current = true
    let current = true
    void request.readFolders(folder).then(
      (result) => {
        if (current) {
          setPage(result)
          setPending(false)
        }
      },
      () => {
        if (current) {
          setError(true)
          setPending(false)
        }
      }
    )
    return () => {
      current = false
      live.current = false
    }
  }, [request, folder])

  function loadMore() {
    if (!page?.next || pending) {
      return
    }
    setPending(true)
    setError(false)
    void request.readFolders(folder, page.next).then(
      (result) => {
        if (live.current) {
          setPage({ entries: [...page.entries, ...result.entries], next: result.next })
          setPending(false)
        }
      },
      () => {
        if (live.current) {
          setError(true)
          setPending(false)
        }
      }
    )
  }
  const children = page?.entries.filter(
    (entry) => entry.isDirectory && !entry.isSymlink && entry.name.toLowerCase() !== '.git'
  )
  const folderLabel = folder || t('explorerMove.root', 'Workspace root')
  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-border">
      <div className="flex items-center gap-2 border-b border-border p-1.5">
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t('explorerMove.parent', 'Go to parent folder')}
          disabled={!folder || disabled}
          onClick={() =>
            onNavigate(folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : '')
          }
        >
          <ArrowUp aria-hidden="true" />
        </Button>
        <TextTooltip text={folderLabel}>
          <span className="min-w-0 truncate font-mono text-xs">{folderLabel}</span>
        </TextTooltip>
      </div>
      <div className="max-h-44 overflow-auto p-1 scrollbar-sleek">
        {children?.map(({ name }) => (
          <Button
            key={name}
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-start"
            disabled={disabled}
            onClick={() => onNavigate(folder ? `${folder}/${name}` : name)}
          >
            <WorkspaceFileIcon path={name} directory />
            <span className="min-w-0 flex-1 truncate text-left">{name}</span>
            <ChevronRight aria-hidden="true" />
          </Button>
        ))}
        {pending && (
          <p role="status" className="p-2 text-xs text-muted-foreground">
            {t('explorerMove.reading', 'Reading folders…')}
          </p>
        )}
        {error && (
          <p role="status" className="p-2 text-xs text-muted-foreground">
            {t('explorerMove.readError', 'Could not list folders. You can type a path above.')}
          </p>
        )}
        {!pending && !error && !children?.length && !page?.next && (
          <p role="status" className="p-2 text-xs text-muted-foreground">
            {t('explorerMove.empty', 'No subfolders')}
          </p>
        )}
        {page?.next && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={loadMore}
            disabled={pending || disabled}
          >
            {t('explorerMove.more', 'Show more')}
          </Button>
        )}
      </div>
    </div>
  )
}

export function FileExplorerTransferDialog({
  request,
  refreshDir,
  onClose,
  onRestoreFocus,
  onTransferred
}: {
  request: ExplorerTransferRequest
  refreshDir: (path: string) => Promise<void>
  onClose: () => void
  onRestoreFocus: () => void
  onTransferred: (result: { completed: string[]; total: number; message?: string }) => void
}): JSX.Element {
  const t = useTranslate()
  const copying = request.kind === 'copy'
  const fieldId = useId()
  const confirmRefactor = useConfirmationDialog()
  const [folder, setFolder] = useState(request.initialFolder)
  const [input, setInput] = useState(request.initialFolder)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  async function submit() {
    if (inFlight.current) {
      return
    }
    const target = parseMoveDestination(request.root, input)
    if (target === null) {
      setError(t('explorerMove.invalid', 'Enter a folder path inside this workspace.'))
      return
    }
    inFlight.current = true
    setBusy(true)
    setError(null)
    await runWithFinally(
      async () => {
        try {
          const result = await request.run(target, confirmRefactor, refreshDir)
          if (result.completed.length) {
            onTransferred(result)
            onClose()
          }
        } catch (reason) {
          setError(
            reason instanceof Error
              ? reason.message
              : copying
                ? t('explorerCopy.failed', 'The item could not be copied.')
                : t('explorerMove.failed', 'The item could not be moved.')
          )
        }
      },
      () => {
        inFlight.current = false
        setBusy(false)
      }
    )
  }
  const name = request.roots[0].name
  return (
    <Dialog open onOpenChange={(open) => !open && !inFlight.current && onClose()}>
      <DialogContent
        size="form"
        busy={busy}
        scrollable
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onRestoreFocus()
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {copying
              ? t('explorerCopy.title', 'Copy to Folder')
              : t('explorerMove.title', 'Move to Folder')}
          </DialogTitle>
          <DialogDescription>
            {copying
              ? request.roots.length === 1
                ? t('explorerCopy.single', 'Copy “{{name}}” within this workspace.', { name })
                : t('explorerCopy.multiple', 'Copy {{count}} items within this workspace.', {
                    count: request.roots.length
                  })
              : request.roots.length === 1
                ? t('explorerMove.single', 'Move “{{name}}” within this workspace.', { name })
                : t('explorerMove.multiple', 'Move {{count}} items within this workspace.', {
                    count: request.roots.length
                  })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-w-0 flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            void submit()
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={fieldId}>{t('explorerMove.destination', 'Destination folder')}</Label>
            <Input
              id={fieldId}
              variant="code"
              value={input}
              placeholder={t('explorerMove.root', 'Workspace root')}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              disabled={busy}
              onChange={(event) => {
                setInput(event.currentTarget.value)
                setError(null)
              }}
            />
          </div>
          <MoveFolderBrowser
            key={folder}
            request={request}
            folder={folder}
            disabled={busy}
            onNavigate={(next) => {
              setFolder(next)
              setInput(next)
              setError(null)
            }}
          />
          {error && (
            <p id={`${fieldId}-error`} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm" disabled={busy}>
                {t('explorerMove.cancel', 'Cancel')}
              </Button>
            </DialogClose>
            <Button type="submit" size="sm" disabled={busy}>
              {busy && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
              {copying
                ? busy
                  ? t('explorerCopy.copying', 'Copying…')
                  : t('auto.components.right.sidebar.FileExplorerRow.98a79948b3', 'Copy')
                : busy
                  ? t('explorerMove.moving', 'Moving…')
                  : t('explorerMove.move', 'Move')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
