import { Suspense, useEffect, useId, useState, type JSX } from 'react'
import { ArrowLeftRight, Loader2 } from 'lucide-react'
import { lazyWithRetry as lazy } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { TextTooltip } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { detectLanguage } from '../../../../../../shared/editor-language/editor-language-detect'
import { readFileExplorerComparison } from './file-explorer-text-comparison'
import type { FileExplorerComparisonRequest } from './file-explorer-comparison-request'

const DiffViewer = lazy(() => import('../../../editor/diff/monaco-view/DiffViewer'))

type Comparison = Awaited<ReturnType<typeof readFileExplorerComparison>>
type ComparisonState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; snapshot: Comparison }

function ComparisonPath({
  side,
  relativePath,
  unsaved
}: {
  side: string
  relativePath: string
  unsaved?: boolean
}): JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex min-w-0 flex-col gap-0.5 px-4 py-2">
      <span className="text-xs text-muted-foreground">
        {side}
        {unsaved && ` · ${t('fileCompare.unsaved', 'Unsaved')}`}
      </span>
      <TextTooltip text={relativePath}>
        <span className="block truncate font-mono text-xs">{relativePath}</span>
      </TextTooltip>
    </div>
  )
}

function ComparisonLoading({ label }: { label: string }): JSX.Element {
  return (
    <div
      className="flex h-full items-center justify-center gap-2 px-4 text-sm text-muted-foreground"
      role="status"
    >
      <Loader2 aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
      {label}
    </div>
  )
}

export function FileExplorerComparisonDialog({
  request,
  onClose,
  onRestoreFocus
}: {
  request: FileExplorerComparisonRequest
  onClose: () => void
  onRestoreFocus: () => void
}): JSX.Element {
  const t = useTranslate()
  const id = useId()
  const [state, setState] = useState<ComparisonState>({ kind: 'loading' })
  const [swapped, setSwapped] = useState(false)
  useEffect(() => {
    let cancelled = false
    void readFileExplorerComparison(request).then(
      (snapshot) => {
        if (!cancelled) {
          setState({ kind: 'ready', snapshot })
        }
      },
      (error: unknown) => {
        if (!cancelled) {
          setState({
            kind: 'error',
            message: error instanceof Error ? error.message : String(error)
          })
        }
      }
    )
    return () => {
      cancelled = true
    }
  }, [request])

  const snapshot = state.kind === 'ready' ? state.snapshot : null
  const original = swapped ? snapshot?.second : snapshot?.first
  const modified = swapped ? snapshot?.first : snapshot?.second
  const modifiedLanguage = modified ? detectLanguage(modified.path) : ''
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        surface="panel"
        className="flex h-[80vh] w-[90vw] max-w-5xl flex-col overflow-hidden sm:max-w-5xl"
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onRestoreFocus()
        }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/60 py-3 pl-4 pr-12">
          <DialogTitle>{t('fileCompare.title', 'Compare Files')}</DialogTitle>
          <Button
            variant="ghost"
            size="xs"
            disabled={!snapshot}
            onClick={() => setSwapped((value) => !value)}
          >
            <ArrowLeftRight aria-hidden="true" />
            {t('fileCompare.swap', 'Swap sides')}
          </Button>
        </div>
        <div className="grid grid-cols-2 divide-x divide-border border-b border-border/60">
          <ComparisonPath
            side={t('fileCompare.original', 'Original')}
            relativePath={original?.relativePath ?? request.nodes[0].relativePath}
            unsaved={original?.unsaved}
          />
          <ComparisonPath
            side={t('fileCompare.modified', 'Modified')}
            relativePath={modified?.relativePath ?? request.nodes[1].relativePath}
            unsaved={modified?.unsaved}
          />
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          {state.kind === 'error' && (
            <div
              className="flex h-full items-center justify-center px-6 text-center text-sm text-destructive"
              role="alert"
            >
              {state.message}
            </div>
          )}
          {state.kind === 'loading' && (
            <ComparisonLoading label={t('fileCompare.reading', 'Reading files…')} />
          )}
          {original &&
            modified &&
            (original.text === modified.text ? (
              <div
                className="flex h-full items-center justify-center px-4 text-sm text-muted-foreground"
                role="status"
              >
                {t('fileCompare.identical', 'The files have identical text.')}
              </div>
            ) : (
              <Suspense
                fallback={
                  <ComparisonLoading label={t('fileCompare.loading', 'Loading comparison…')} />
                }
              >
                <DiffViewer
                  key={original.path}
                  modelKey={`file-explorer-comparison:${id}:${swapped}`}
                  originalContent={original.text}
                  modifiedContent={modified.text}
                  language={
                    detectLanguage(original.path) === modifiedLanguage
                      ? modifiedLanguage
                      : 'plaintext'
                  }
                  originalFile={original}
                  filePath={modified.path}
                  relativePath={modified.relativePath}
                  sideBySide
                />
              </Suspense>
            ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
