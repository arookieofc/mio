import { useEffect, useMemo, useRef, useState } from 'react'
import { FileCode2, Loader2, X } from 'lucide-react'
import { SourceLocationPreview } from './SourceLocationPreview'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { CodeChooserState } from '@/store/code-intelligence/use-code-intelligence-store'
import { parseOpenIdeaLibraryPath } from '../../../../../shared/editor/openidea-library-path'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'

function displayRelativeLocation(filePath: string, workspaceRoot: string | null): string {
  const normFile = filePath.replace(/\\/g, '/')
  if (workspaceRoot) {
    const normRoot = workspaceRoot.replace(/\\/g, '/').replace(/\/+$/, '')
    if (normFile.toLowerCase().startsWith(`${normRoot.toLowerCase()}/`)) {
      return normFile.slice(normRoot.length + 1)
    }
  }
  const parts = normFile.split('/')
  return parts.length > 3 ? `.../${parts.slice(-3).join('/')}` : normFile
}

export function CodeNavigationChooserPopover({
  chooser,
  workspaceRoot,
  onClose
}: {
  chooser: CodeChooserState
  workspaceRoot: string | null
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const filterRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const jumpToLocation = useCodeIntelligenceStore((s) => s.jumpToLocation)
  const openLocation = chooser.openLocation ?? jumpToLocation
  const definition = chooser.definitionPreview
  const showList = !definition || chooser.items.length > 1

  function dismiss() {
    onClose()
    if (definition?.scope.isCurrent()) {
      definition.scope.restoreFocus()
    }
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) {
      return chooser.items
    }
    return chooser.items.filter(
      (item) =>
        item.filePath.toLowerCase().includes(needle) ||
        (item.preview?.toLowerCase().includes(needle) ?? false)
    )
  }, [chooser.items, query])

  const activeIdx = Math.min(selectedIndex, Math.max(0, filtered.length - 1))

  const currentLocation = filtered[activeIdx]

  function moveSelection(index: number) {
    setSelectedIndex(index)
    listRef.current
      ?.querySelector(`[data-chooser-index="${index}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }

  useEffect(() => {
    const focusTarget = filterRef.current ?? panelRef.current
    focusTarget?.focus()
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

  const left = Math.max(
    12,
    Math.min(chooser.anchor.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 520)
  )
  const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800
  const top = Math.max(12, Math.min(chooser.anchor.y, viewportHeight - 340))
  const maxHeight = definition ? Math.max(0, viewportHeight - top - 12) : undefined

  return (
    <div
      ref={panelRef}
      role="dialog"
      tabIndex={-1}
      aria-busy={definition?.loading || undefined}
      aria-label={chooser.title}
      data-code-navigation-chooser="true"
      style={{ left, top, maxHeight }}
      className="fixed z-50 flex w-[500px] max-h-[calc(100dvh-24px)] max-w-[calc(100vw-24px)] flex-col overflow-auto scrollbar-sleek rounded-lg border border-border bg-popover text-popover-foreground shadow-floating focus-visible:outline-none"
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) {
          return
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          dismiss()
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          moveSelection(Math.min(activeIdx + 1, Math.max(0, filtered.length - 1)))
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          moveSelection(Math.max(0, activeIdx - 1))
        } else if (e.key === 'Enter' && filtered[activeIdx]) {
          e.preventDefault()
          openLocation(filtered[activeIdx])
        }
      }}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-xs font-semibold text-foreground">{chooser.title}</span>
          {!definition?.loading && !definition?.unavailable && (
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
              {chooser.source === 'lsp'
                ? t('auto.components.editor.codeIntelligence.sourceLsp', 'LSP')
                : chooser.source === 'index'
                  ? t('ideTestNav.index', 'Project index')
                  : t('auto.components.editor.codeIntelligence.sourceSyntax', 'Syntax')}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('auto.components.editor.codeIntelligence.close', 'Close')}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {showList && (
        <div className="border-b border-border/60 px-2.5 py-1.5">
          <input
            ref={filterRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            placeholder={
              chooser.source === 'index'
                ? t('ideTestNav.filter', 'Filter by file path…')
                : t(
                    'auto.components.editor.codeIntelligence.filterTargetsPlaceholder',
                    'Filter targets by file or line content...'
                  )
            }
            className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>
      )}

      {showList && (
        <div
          ref={listRef}
          className={cn(
            'overflow-y-auto py-1 scrollbar-sleek',
            definition ? 'max-h-36 shrink-0' : 'max-h-64'
          )}
        >
          {filtered.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-muted-foreground">
              {t(
                'auto.components.editor.codeIntelligence.noMatchingLocations',
                'No matching locations'
              )}
            </div>
          ) : (
            filtered.map((item, idx) => {
              const rel =
                parseOpenIdeaLibraryPath(item.filePath)?.title ??
                displayRelativeLocation(item.filePath, workspaceRoot)
              const selected = idx === activeIdx
              return (
                <button
                  key={`${item.filePath}:${item.line}:${item.column}:${item.symbolName ?? ''}`}
                  type="button"
                  data-chooser-index={idx}
                  onClick={() => (definition ? moveSelection(idx) : openLocation(item))}
                  onDoubleClick={definition ? () => openLocation(item) : undefined}
                  onMouseEnter={definition ? undefined : () => setSelectedIndex(idx)}
                  className={cn(
                    'flex w-full flex-col gap-0.5 px-3 py-1.5 text-left transition-colors',
                    selected ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="flex min-w-0 items-center gap-1.5 font-medium text-foreground">
                      <FileCode2 className="size-3.5 shrink-0 text-primary" />
                      <span className="truncate">{rel}</span>
                    </span>
                    {(chooser.source !== 'index' || item.line !== 1 || item.column !== 1) && (
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                        :{item.line}:{item.column}
                      </span>
                    )}
                  </div>
                  {item.preview ? (
                    <div className="truncate pl-5 font-mono text-[11px] text-muted-foreground">
                      {item.preview}
                    </div>
                  ) : null}
                </button>
              )
            })
          )}
        </div>
      )}
      {definition?.loading && (
        <p
          role="status"
          className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground"
        >
          <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
          {t('ideDefinitionPreview.loading', 'Finding definitions…')}
        </p>
      )}
      {definition && !definition.loading && chooser.items.length === 0 && (
        <p role="status" className="px-3 py-2 text-xs text-muted-foreground">
          {definition.unavailable
            ? t(
                'ideDefinitionPreview.unavailable',
                'Definition preview is unavailable for this file.'
              )
            : definition.incomplete
              ? t('ideLibrarySource.partialNavigation', 'Some navigation results are unavailable.')
              : t('ideDefinitionPreview.empty', 'No definitions found.')}
        </p>
      )}
      {definition && currentLocation && (
        <SourceLocationPreview
          key={JSON.stringify([
            currentLocation.filePath,
            currentLocation.line,
            currentLocation.column
          ])}
          workspace={definition.scope.workspace}
          pairingRevision={definition.scope.pairingRevision}
          isCurrent={definition.scope.isCurrent}
          location={currentLocation}
          word={chooser.symbol}
          radius={5}
          open={() => openLocation(currentLocation)}
        />
      )}
      {definition?.incomplete && chooser.items.length > 0 && (
        <p className="border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
          {t('ideLibrarySource.partialNavigation', 'Some navigation results are unavailable.')}
        </p>
      )}
    </div>
  )
}
