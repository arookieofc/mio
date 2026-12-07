import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import type {
  EditorQuickFixList,
  EditorQuickFixPreview,
  EditorQuickFixRequest
} from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { WorkspaceEditFileList } from './WorkspaceEditFileList'

export function QuickFixDialog({ request }: { request: EditorQuickFixRequest }) {
  const t = useTranslate()
  const refactor = request.scope === 'refactor'
  const [attempt, refresh] = useState(0)
  const [list, setList] = useState<EditorQuickFixList>()
  const [selection, select] = useState<{ title: string; preview: EditorQuickFixPreview }>()
  const [phase, setPhase] = useState<'preview' | 'applied' | 'undone'>('preview')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(0)
  const disposal = useRef<() => void>(() => {})
  useEffect(() => {
    const id = ++active.current
    disposal.current = () => {}
    setList(undefined)
    select(undefined)
    setError('')
    setBusy(false)
    setPhase('preview')
    void request
      .load()
      .then((result) => {
        if (active.current !== id) {
          result.dispose()
        } else {
          disposal.current = result.dispose
          setList(result)
        }
      })
      .catch((reason) => {
        if (active.current === id) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      })
    return () => {
      active.current = id + 1
      disposal.current()
    }
  }, [request, attempt])
  async function run(operation: () => Promise<void>) {
    const id = active.current
    setBusy(true)
    setError('')
    try {
      await operation()
    } catch (reason) {
      if (active.current === id) {
        setError(reason instanceof Error ? reason.message : String(reason))
      }
    }
    if (active.current === id) {
      setBusy(false)
    }
  }
  const close = () => useCodeIntelligenceStore.setState({ quickFixRequest: null })
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          close()
        }
      }}
    >
      <DialogContent size="list" phoneSheet scrollable showCloseButton>
        <DialogHeader>
          <DialogTitle>
            {refactor ? t('ideRefactor.title', 'Refactor…') : t('ideFix.title', 'Quick Fix')}
          </DialogTitle>
          <DialogDescription>
            {selection?.title ??
              (refactor
                ? t('ideRefactor.choose', 'Choose a refactoring to preview its file edits.')
                : t('ideFix.choose', 'Choose a fix to preview its file edits.'))}
          </DialogDescription>
        </DialogHeader>
        {!list && !error && (
          <p role="status" className="text-sm text-muted-foreground">
            {refactor
              ? t('ideRefactor.loading', 'Looking for refactorings…')
              : t('ideFix.loading', 'Looking for fixes…')}
          </p>
        )}
        {list &&
          !selection &&
          (list.actions.length ? (
            <div className="flex flex-col gap-1">
              {list.actions.map((action) => (
                <Button
                  key={action.id}
                  variant="ghost"
                  className="h-auto justify-start whitespace-normal text-left"
                  disabled={busy || Boolean(action.disabled)}
                  title={action.disabled ?? undefined}
                  onClick={() => {
                    const id = active.current
                    void run(async () => {
                      const preview = await list.preview(action.id)
                      if (active.current !== id) {
                        preview.dispose()
                        return
                      }
                      disposal.current = preview.dispose
                      select({ title: action.title, preview })
                    })
                  }}
                >
                  {action.title}
                </Button>
              ))}
            </div>
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              {refactor
                ? t('ideRefactor.none', 'No extraction or inline refactoring here.')
                : t('ideFix.none', 'No quick fixes at this location.')}
            </p>
          ))}
        {selection && (
          <>
            {selection.preview.hasCommand && (
              <p className="text-xs text-muted-foreground">
                {t(
                  'ideFix.textEdits',
                  'This fix also includes a command. Apply runs the listed edits without running the command.'
                )}
              </p>
            )}
            <WorkspaceEditFileList
              files={selection.preview.files}
              steps={selection.preview.steps}
            />
            {phase !== 'preview' && (
              <p role="status" className="text-sm">
                {phase === 'undone'
                  ? t('ideFix.undone', 'Edit undone.')
                  : t('ideFix.applied', 'Edits applied.')}
              </p>
            )}
            <div className="flex justify-end gap-2">
              {phase === 'preview' && (
                <Button
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      await selection.preview.apply()
                      setPhase('applied')
                    })
                  }
                >
                  {t('ideFix.apply', 'Apply edits')}
                </Button>
              )}
              {phase === 'applied' &&
                (selection.preview.canUndo || selection.preview.awaitingReceipt) && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      void run(async () => {
                        await selection.preview.undo()
                        setPhase('undone')
                      })
                    }
                  >
                    {t('ideFix.undo', 'Undo workspace edit')}
                  </Button>
                )}
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="break-words text-sm text-destructive">
            {error}
          </p>
        )}
        {((selection && phase === 'preview') || error) && !selection?.preview.awaitingReceipt && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => refresh((n) => n + 1)}>
            {refactor
              ? t('ideRefactor.reload', 'Refresh refactorings')
              : t('ideFix.reload', 'Refresh quick fixes')}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  )
}
