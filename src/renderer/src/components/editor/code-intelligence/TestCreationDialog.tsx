import { runWithFinally } from '@/lib/run-with-finally'
import { useState } from 'react'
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
import type { EditorTestCreationRequest } from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'

export function TestCreationDialog({ request }: { request: EditorTestCreationRequest }) {
  const t = useTranslate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const close = () =>
    useCodeIntelligenceStore.setState((state) =>
      state.testCreationRequest === request ? { testCreationRequest: null } : state
    )

  async function create() {
    setBusy(true)
    setError('')
    await runWithFinally(
      async () => {
        try {
          await request.create()
          close()
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      },
      () => {
        setBusy(false)
      }
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent size="list" phoneSheet scrollable busy={busy} showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{t('ideTestNav.createTitle', 'Create Test')}</DialogTitle>
          <DialogDescription>
            {t(
              'ideTestNav.createDescription',
              'No matching test was found. Create a test file with this starter template.'
            )}
          </DialogDescription>
        </DialogHeader>
        <p className="break-all font-mono text-xs">{request.proposal.relativePath}</p>
        <pre className="scrollbar-editor overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs">
          {request.proposal.content}
        </pre>
        {error && (
          <p role="alert" className="break-words text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={close}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button disabled={busy} onClick={() => void create()}>
            {busy ? t('ideTestNav.creating', 'Creating…') : t('ideTestNav.create', 'Create File')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
