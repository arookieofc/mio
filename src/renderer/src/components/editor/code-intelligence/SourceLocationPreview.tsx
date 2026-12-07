import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { basename } from '@/lib/path'
import type { CodeLocation } from '@/store/code-intelligence/code-intelligence-types'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { parseOpenIdeaLibraryPath } from '../../../../../shared/editor/openidea-library-path'
import { loadSourceLocationPreview, type SourceLocationSnippet } from './source-location-preview'

function PreviewCode({
  text,
  selected,
  location,
  word
}: {
  text: string
  selected: boolean
  location: CodeLocation
  word: string
}) {
  const from = Math.max(0, location.column - 1)
  if (!selected || !word || text.slice(from, from + word.length) !== word) {
    return <>{text}</>
  }
  return (
    <>
      {text.slice(0, from)}
      <mark className="rounded-sm bg-search-match/40 text-foreground">{word}</mark>
      {text.slice(from + word.length)}
    </>
  )
}

export function SourceLocationPreview({
  workspace,
  pairingRevision,
  isCurrent,
  location,
  word,
  radius = 2,
  open,
  className
}: {
  workspace: EditorSourceWorkspace
  pairingRevision?: number
  isCurrent: () => boolean
  location: CodeLocation
  word: string
  radius?: number
  open: () => void
  className?: string
}) {
  const t = useTranslate()
  const [preview, setPreview] = useState<SourceLocationSnippet | null | undefined>(undefined)
  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      if (!isCurrent()) {
        setPreview(null)
        return
      }
      void loadSourceLocationPreview(
        workspace,
        pairingRevision,
        location,
        radius,
        controller.signal
      )
        .catch(() => null)
        .then((result) => {
          if (!controller.signal.aborted) {
            setPreview(isCurrent() ? result : null)
          }
        })
    }, 120)
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [location, workspace, pairingRevision, isCurrent, radius])

  return (
    <section
      aria-label={t('ideReferences.sourcePreview', 'Source preview')}
      className={cn('flex min-h-0 min-w-0 flex-col border-t border-border', className)}
    >
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-2 py-0.5">
        <span className="truncate font-mono text-xs" title={location.filePath}>
          {parseOpenIdeaLibraryPath(location.filePath)?.title ?? basename(location.filePath)}:
          {location.line}
          {preview?.draft && (
            <span className="ml-2 font-sans text-muted-foreground">
              {t('ideReferences.draft', 'Unsaved draft')}
            </span>
          )}
        </span>
        <Button type="button" variant="ghost" size="xs" onClick={open}>
          {t('ideReferences.openSource', 'Open source')}
        </Button>
      </div>
      {preview?.lines.length ? (
        <pre className="scrollbar-sleek min-h-0 overflow-auto py-1 font-mono text-xs leading-5">
          {preview.lines.map(({ number, text }) => (
            <span
              className={cn('block min-w-max px-2', number === location.line && 'bg-accent/60')}
              key={number}
            >
              <span
                aria-hidden
                className="mr-3 inline-block min-w-6 select-none text-right tabular-nums text-muted-foreground"
              >
                {number}
              </span>
              <PreviewCode
                text={text}
                selected={number === location.line}
                location={location}
                word={word}
              />
            </span>
          ))}
        </pre>
      ) : (
        <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
          {preview === undefined
            ? t('ideReferences.previewLoading', 'Loading source…')
            : t('ideReferences.previewUnavailable', 'Source preview unavailable.')}
        </p>
      )}
    </section>
  )
}
