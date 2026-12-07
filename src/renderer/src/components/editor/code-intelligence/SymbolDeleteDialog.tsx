import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type {
  SymbolDeletePreview,
  SymbolDeleteRequest
} from '@/store/code-intelligence/symbol-delete-request'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'

function close(request: SymbolDeleteRequest) {
  if (useCodeIntelligenceStore.getState().symbolDeleteRequest === request) {
    useCodeIntelligenceStore.setState({ symbolDeleteRequest: null })
  }
}

export function SymbolDeleteDialog({ request }: { request: SymbolDeleteRequest }) {
  const t = useTranslate()
  const [preview, setPreview] = useState<SymbolDeletePreview>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const operation = useRef<AbortController | null>(null)
  const cancelButton = useRef<HTMLButtonElement>(null)
  const inspected = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    operation.current = controller
    setPreview(undefined)
    setError('')
    setBusy(false)
    void request.load(controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) {
          setPreview(result)
        }
      },
      (reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      }
    )
    return () => controller.abort()
  }, [request])

  function dismiss() {
    operation.current?.abort()
    close(request)
  }

  function apply() {
    const signal = operation.current?.signal
    if (!preview || !signal || signal.aborted || busy) {
      return
    }
    setBusy(true)
    setError('')
    void preview.apply(signal).then(
      () => close(request),
      (reason: unknown) => {
        if (!signal.aborted) {
          setPreview(undefined)
          setError(reason instanceof Error ? reason.message : String(reason))
          setBusy(false)
        }
      }
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          dismiss()
        }
      }}
    >
      <DialogContent
        size="list"
        surface="security"
        scrollable
        phoneSheet
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          cancelButton.current?.focus()
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (!inspected.current) {
            request.restoreFocus()
          }
        }}
      >
        <DialogHeader>
          <DialogTitle>{t('ideSymbolDelete.title', 'Safe Delete Symbol')}</DialogTitle>
          <DialogDescription>
            {t(
              'ideSymbolDelete.description',
              'Review the declaration and its usages before removing it from the editor.'
            )}
          </DialogDescription>
        </DialogHeader>

        {!preview && !error && (
          <p role="status" className="text-sm text-muted-foreground">
            {t('ideSymbolDelete.searching', 'Checking symbol usages…')}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-status-warning-foreground">
            {error}
          </p>
        )}
        {preview && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2">
                <span className="break-all font-mono text-sm font-semibold">{preview.name}</span>
                <span className="break-all font-mono text-xs text-muted-foreground">
                  {preview.relativePath}:{preview.fromLine}
                  {preview.toLine > preview.fromLine ? `–${preview.toLine}` : ''}
                </span>
              </div>
              <pre className="scrollbar-sleek max-h-40 overflow-auto rounded-md border border-border bg-muted px-3 py-2 font-mono text-xs text-foreground">
                {preview.text.length > 12000 ? `${preview.text.slice(0, 12000)}…` : preview.text}
              </pre>
            </div>
            <p className="text-sm">
              {preview.usages.length
                ? t(
                    'ideSymbolDelete.found',
                    'The language service found usages outside the declaration.'
                  )
                : t(
                    'ideSymbolDelete.none',
                    'The language service found no usages outside the declaration.'
                  )}
            </p>
            {preview.incomplete && (
              <p role="status" className="text-sm text-status-warning-foreground">
                {t(
                  'ideSafeDelete.partial',
                  'The search is incomplete. Some usages may be missing.'
                )}
              </p>
            )}
            {preview.usages.length > 0 && (
              <ul className="scrollbar-sleek max-h-48 overflow-y-auto rounded-md border border-border">
                {preview.usages.map((usage) => {
                  const label = [usage.relativePath, usage.line, usage.column].join(':')
                  return (
                    <li key={label}>
                      <Button
                        variant="ghost-inset"
                        size="sm"
                        className="w-full min-w-0 justify-start"
                        disabled={busy}
                        title={label}
                        onClick={() => {
                          inspected.current = true
                          dismiss()
                          preview.openUsage(usage)
                        }}
                      >
                        <span className="truncate font-mono text-xs">{label}</span>
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}
            {busy && (
              <p role="status" className="text-sm text-muted-foreground">
                {t('ideSymbolDelete.rechecking', 'Rechecking usages before deleting…')}
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button ref={cancelButton} variant="ghost" onClick={dismiss}>
            {t('common.cancel', 'Cancel')}
          </Button>
          {preview && (
            <Button variant="destructive" disabled={busy} onClick={apply}>
              {preview.usages.length || preview.incomplete
                ? t('ideSafeDelete.anyway', 'Delete anyway')
                : t('ideSymbolDelete.delete', 'Delete declaration')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
