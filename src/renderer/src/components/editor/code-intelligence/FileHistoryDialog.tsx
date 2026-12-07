import { Suspense, useEffect, useId, useState } from 'react'
import { lazyWithRetry } from '@/app-shell/startup/lazy-with-retry'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type {
  EditorFileHistory,
  EditorFileHistoryRequest
} from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'

const DiffViewer = lazyWithRetry(() => import('../diff/monaco-view/DiffViewer'))

export function FileHistoryDialog({ request }: { request: EditorFileHistoryRequest }) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const comparisonId = useId()
  const modelKey = `local-history:${request.viewId}`
  const [history, setHistory] = useState<EditorFileHistory>()
  const [selected, setSelected] = useState(0)
  const [snapshot, setSnapshot] = useState<string>()
  const [error, setError] = useState('')
  const [restoring, setRestoring] = useState(false)
  const revision = history?.revisions[selected]
  const unchanged = snapshot === request.currentText

  useEffect(() => {
    let active = true
    setHistory(undefined)
    setSnapshot(undefined)
    setSelected(0)
    setError('')
    void request
      .load()
      .then((result) => {
        if (active) {
          setHistory(result)
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      })
    return () => {
      active = false
    }
  }, [request])

  useEffect(() => {
    if (!history || !revision) {
      return
    }
    let active = true
    void history
      .read(revision.id)
      .then((result) => {
        if (active) {
          setSnapshot(result)
        }
      })
      .catch((reason: unknown) => {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      })
    return () => {
      active = false
    }
  }, [history, revision])

  function close() {
    useCodeIntelligenceStore.setState((state) =>
      state.fileHistoryRequest === request ? { fileHistoryRequest: null } : state
    )
  }
  async function restore() {
    if (snapshot === undefined || unchanged || !history?.restore || restoring) {
      return
    }
    setRestoring(true)
    setError('')
    try {
      await history.restore(snapshot)
      close()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
      setRestoring(false)
    }
  }
  const formatTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' })
  const loading = (
    <p role="status" className="p-3 text-sm text-muted-foreground">
      {t('ideFileHistory.loading', 'Reading file history…')}
    </p>
  )
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !restoring) {
          close()
        }
      }}
    >
      <DialogContent size="review" phoneSheet busy={restoring} showCloseButton={!restoring}>
        <DialogHeader>
          <DialogTitle>{t('ideFileHistory.title', 'Local History…')}</DialogTitle>
          <DialogDescription>
            {t(
              'ideFileHistory.description',
              'Compare a recorded revision with the current editor buffer.'
            )}
          </DialogDescription>
        </DialogHeader>
        {history && revision && (
          <Select
            value={String(selected)}
            disabled={restoring}
            onValueChange={(index) => {
              setSnapshot(undefined)
              setError('')
              setSelected(Number(index))
            }}
          >
            <SelectTrigger
              className="min-w-0 w-full"
              aria-label={t('ideFileHistory.revision', 'Revision')}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {history.revisions.map(({ id, timestampMs, label }, index) => (
                <SelectItem key={`${id}:${timestampMs}:${label}`} value={String(index)}>
                  <time dateTime={new Date(timestampMs).toISOString()}>
                    {formatTime.format(timestampMs)}
                  </time>
                  <span className="truncate text-muted-foreground">
                    {label === 'Original'
                      ? t('ideFileHistory.original', 'Original')
                      : label === 'External change'
                        ? t('ideFileHistory.changed', 'File changed')
                        : label === 'Saved'
                          ? t('ideFileHistory.saved', 'Saved')
                          : label}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-md border border-border">
          {snapshot !== undefined && history && revision ? (
            unchanged ? (
              <p role="status" className="p-3 text-sm text-muted-foreground">
                {t('ideFileHistory.identical', 'The revision matches the current editor buffer.')}
              </p>
            ) : (
              <Suspense fallback={loading}>
                <DiffViewer
                  modelKey={modelKey}
                  originalModelKey={`${modelKey}:${revision.id}`}
                  modifiedModelKey={`${modelKey}:${comparisonId}`}
                  modelOwnerKey={request.fileId}
                  originalContent={snapshot}
                  modifiedContent={request.currentText}
                  language={request.language}
                  filePath={request.filePath}
                  relativePath={history.relativePath}
                  sideBySide={false}
                />
              </Suspense>
            )
          ) : !error && history?.revisions.length === 0 ? (
            <p role="status" className="p-3 text-sm text-muted-foreground">
              {t(
                'ideFileHistory.empty',
                'The workspace host has recorded no revisions for this file.'
              )}
            </p>
          ) : !error ? (
            loading
          ) : null}
        </div>
        {error && (
          <p role="alert" className="break-words text-sm text-destructive">
            {error}
          </p>
        )}
        {history?.restore && (
          <DialogFooter>
            <Button
              disabled={snapshot === undefined || unchanged || restoring}
              onClick={() => void restore()}
            >
              {t('ideFileHistory.restore', 'Restore as draft')}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
