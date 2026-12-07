import { runWithFinally } from '@/lib/run-with-finally'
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
import { createNonSecureContextUuid as createBrowserUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { useTranslate } from '@/i18n/use-translate'
import type {
  EditorChangeSignatureRequest,
  EditorChangeSignatureTarget,
  EditorQuickFixPreview
} from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { OpenIdeaChangeSignatureInput } from '../../../../../shared/rpc-contract/editor/openidea-change-signature'
import { ChangeSignatureFields, type SignatureForm } from './ChangeSignatureFields'
import { WorkspaceEditFileList } from './WorkspaceEditFileList'

export function ChangeSignatureDialog({ request }: { request: EditorChangeSignatureRequest }) {
  const t = useTranslate()
  const [target, setTarget] = useState<EditorChangeSignatureTarget>()
  const [form, setForm] = useState<SignatureForm>()
  const [preview, setPreview] = useState<EditorQuickFixPreview>()
  const [warnings, setWarnings] = useState<string[]>()
  const [phase, setPhase] = useState<'preview' | 'applied' | 'undone'>('preview')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(0)
  const disposal = useRef<() => void>(() => {})
  const close = () => useCodeIntelligenceStore.setState({ changeSignatureRequest: null })

  useEffect(() => {
    const id = ++active.current
    disposal.current = () => {}
    setTarget(undefined)
    setForm(undefined)
    setPreview(undefined)
    setWarnings(undefined)
    setPhase('preview')
    setBusy(false)
    setError('')
    void request
      .load()
      .then((result) => {
        if (active.current !== id) {
          result.dispose()
          return
        }
        const { modifier, methodName, returnType, parameters } = result.signature
        disposal.current = result.dispose
        setTarget(result)
        setForm({
          modifier,
          methodName,
          returnType,
          delegate: false,
          parameters: parameters.map((p) => ({ ...p, id: createBrowserUuid() }))
        })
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
  }, [request])

  async function run<T>(operation: () => Promise<T>): Promise<T | undefined> {
    const id = active.current
    setBusy(true)
    setError('')
    return runWithFinally(
      async () => {
        try {
          return await operation()
        } catch (reason) {
          if (active.current === id) {
            setError(reason instanceof Error ? reason.message : String(reason))
          }
          return undefined
        }
      },
      () => {
        if (active.current === id) {
          setBusy(false)
        }
      }
    )
  }

  async function buildPreview(acceptWarnings: boolean) {
    const submitted = OpenIdeaChangeSignatureInput.safeParse(form)
    if (
      !submitted.success ||
      !target ||
      submitted.data.parameters.some((row) => row.originalIndex === -1 && !row.defaultValue)
    ) {
      setError(
        t(
          'ideChangeSignature.incomplete',
          'Enter the method name, types, parameter names and defaults for added parameters.'
        )
      )
      return
    }
    const id = active.current
    const { data } = submitted
    setWarnings(undefined)
    const result = await run(() => target.preview(data, acceptWarnings))
    if (!result) {
      return
    }
    if (active.current !== id) {
      if (result.kind === 'preview') {
        result.edit.dispose()
      }
      return
    }
    if (result.kind === 'warnings') {
      setWarnings(result.messages)
    } else {
      disposal.current = result.edit.dispose
      setPreview(result.edit)
    }
  }

  async function apply(undo: boolean) {
    if (!preview) {
      return
    }
    const id = active.current
    const nextPhase = await run(async () => {
      await (undo ? preview.undo() : preview.apply())
      return undo ? 'undone' : 'applied'
    })
    if (nextPhase && active.current === id) {
      setPhase(nextPhase)
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          close()
        }
      }}
    >
      <DialogContent size="list" phoneSheet scrollable busy={busy} showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle>{t('ideChangeSignature.title', 'Change Signature…')}</DialogTitle>
          <DialogDescription>
            {t(
              'ideChangeSignature.description',
              'Update a Java method and its call sites together.'
            )}
          </DialogDescription>
        </DialogHeader>
        {!form && !error && (
          <p role="status" className="text-sm text-muted-foreground">
            {t('ideChangeSignature.loading', 'Reading method signature…')}
          </p>
        )}
        {form && target && !preview && (
          <ChangeSignatureFields
            form={form}
            throwsTypes={target.signature.throwsTypes}
            disabled={busy}
            onChange={(next) => {
              setForm(next)
              setWarnings(undefined)
              setError('')
            }}
          />
        )}
        {warnings && (
          <div
            role="alert"
            className="space-y-1 rounded-md border border-status-warning-border bg-status-warning-background p-2 text-sm text-status-warning-foreground"
          >
            <p>
              {t(
                'ideChangeSignature.warnings',
                'The language server reported warnings about this signature.'
              )}
            </p>
            {warnings.length > 0 && (
              <ul className="list-disc pl-4">
                {warnings.map((message) => (
                  <li key={message}>{message}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {preview && <WorkspaceEditFileList files={preview.files} />}
        {phase !== 'preview' && (
          <p role="status" className="text-sm">
            {phase === 'applied'
              ? t('ideFix.applied', 'Edits applied.')
              : t('ideFix.undone', 'Edit undone.')}
          </p>
        )}
        {error && (
          <p role="alert" className="break-words text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          {preview && phase === 'preview' && !preview.awaitingReceipt && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setPreview(undefined)
                setError('')
              }}
            >
              {t('ideChangeSignature.back', 'Edit signature')}
            </Button>
          )}
          {!preview && form && (
            <Button disabled={busy} onClick={() => void buildPreview(Boolean(warnings))}>
              {busy
                ? t('ideChangeSignature.checking', 'Checking changes…')
                : warnings
                  ? t('ideChangeSignature.accept', 'Preview with warnings')
                  : t('ideChangeSignature.preview', 'Preview changes')}
            </Button>
          )}
          {preview && phase === 'preview' && (
            <Button disabled={busy} onClick={() => void apply(false)}>
              {t('ideFix.apply', 'Apply edits')}
            </Button>
          )}
          {preview && phase === 'applied' && (preview.canUndo || preview.awaitingReceipt) && (
            <Button disabled={busy} variant="outline" onClick={() => void apply(true)}>
              {t('ideFix.undo', 'Undo workspace edit')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
