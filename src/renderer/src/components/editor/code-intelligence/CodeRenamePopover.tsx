import { useEffect, useRef, useState } from 'react'
import type { EditorRenamePreview } from '@/store/code-intelligence/code-intelligence-types'
import { Pencil, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../ui/button'
import {
  useCodeIntelligenceStore,
  type CodeRenameRequest
} from '@/store/code-intelligence/use-code-intelligence-store'

export function CodeRenamePopover({
  request,
  onClose
}: {
  request: CodeRenameRequest
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [value, setValue] = useState(request.currentName)
  const [preview, setPreview] = useState<EditorRenamePreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(false)
  const inflight = useRef(false)
  const retained = useRef<EditorRenamePreview | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const commitRename = useCodeIntelligenceStore((s) => s.commitRename)

  useEffect(() => {
    active.current = true
    inputRef.current?.focus()
    inputRef.current?.select()
    return () => {
      active.current = false
      retained.current?.dispose()
    }
  }, [])

  useEffect(() => {
    const onPointerDown = (e: PointerEvent): void => {
      if (e.target instanceof Node && !panelRef.current?.contains(e.target)) {
        onClose()
      }
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [onClose])

  async function submit(): Promise<void> {
    const name = value.trim()
    if (!name || name === request.currentName || inflight.current) {
      return
    }
    if (!request.target) {
      await commitRename(name)
      return
    }
    inflight.current = true
    setBusy(true)
    setError('')
    try {
      if (preview) {
        await preview.apply()
        if (active.current) {
          onClose()
        }
      } else {
        const result = await request.target.preview(name)
        if (active.current) {
          retained.current = result
          setPreview(result)
        } else {
          result.dispose()
        }
      }
    } catch (reason) {
      if (active.current) {
        if (!preview?.awaitingReceipt) {
          retained.current?.dispose()
          retained.current = null
          setPreview(null)
        }
        setError(reason instanceof Error ? reason.message : String(reason))
      }
    }
    inflight.current = false
    if (active.current) {
      setBusy(false)
    }
  }

  const left = Math.max(
    12,
    Math.min(request.anchor.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 340)
  )
  const top = Math.max(
    12,
    Math.min(
      request.anchor.y,
      (typeof window !== 'undefined' ? window.innerHeight : 800) - (preview ? 340 : 120)
    )
  )

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label={t('auto.components.editor.codeIntelligence.renameSymbol', 'Rename Symbol')}
      data-code-rename-popover="true"
      style={{ left, top }}
      className="fixed z-50 flex w-80 flex-col gap-2 rounded-lg border border-border bg-popover p-2.5 text-popover-foreground shadow-xl"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          onClose()
        }
      }}
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <Pencil className="size-3 text-primary" />
          <span>{t('auto.components.editor.codeIntelligence.renameSymbol', 'Rename Symbol')}</span>
          <span className="rounded bg-muted px-1 py-0 text-[10px] text-muted-foreground">
            {request.lspAvailable
              ? t('auto.components.editor.codeIntelligence.renameScopeWorkspace', 'Workspace')
              : t('auto.components.editor.codeIntelligence.renameScopeCurrentFile', 'Current file')}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('auto.components.editor.codeIntelligence.cancelRename', 'Cancel rename')}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-3" />
        </button>
      </div>

      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={value}
          disabled={busy || preview?.awaitingReceipt}
          onChange={(e) => {
            retained.current?.dispose()
            retained.current = null
            setPreview(null)
            setError('')
            setValue(e.target.value)
          }}
          className="h-7 min-w-0 flex-1 rounded border border-border bg-background px-2 font-mono text-xs text-foreground outline-none focus:border-primary"
        />
        <Button
          type="submit"
          size="xs"
          variant="default"
          disabled={busy || !value.trim() || value.trim() === request.currentName}
        >
          {request.target && !preview
            ? t('auto.components.editor.codeIntelligence.previewRename', 'Preview')
            : t('auto.components.editor.codeIntelligence.applyAction', 'Apply')}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {preview && (
        <ul className="scrollbar-sleek max-h-48 overflow-y-auto border-t border-border pt-1 text-xs">
          {preview.files.map((file) => (
            <li key={file.path}>
              <details>
                <summary className="cursor-pointer break-all px-1 py-1">
                  {file.path} ({file.edits.length})
                </summary>
                <ul className="pl-4 font-mono text-muted-foreground">
                  {file.edits.map((edit) => (
                    <li key={JSON.stringify([edit.range, edit.new_text])}>
                      {edit.range.start.line + 1}:{edit.range.start.col + 1} → {edit.new_text}
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
