import { useMemo } from 'react'
import { ListTree } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { CodeDocumentSymbol } from '@/store/code-intelligence/code-intelligence-types'
import {
  useCodeIntelligenceStore,
  type CodeOutlineState
} from '@/store/code-intelligence/use-code-intelligence-store'

import { CodeNavigationPicker } from './CodeNavigationPicker'

type FlatOutlineEntry = {
  symbol: CodeDocumentSymbol
  depth: number
}

function flattenOutline(symbols: readonly CodeDocumentSymbol[], depth = 0): FlatOutlineEntry[] {
  const out: FlatOutlineEntry[] = []
  for (const sym of symbols) {
    out.push({ symbol: sym, depth })
    if (sym.children.length > 0) {
      out.push(...flattenOutline(sym.children, depth + 1))
    }
  }
  return out
}

function matchesOutline(entry: FlatOutlineEntry, needle: string): boolean {
  return entry.symbol.name.toLowerCase().includes(needle)
}

export function CodeOutlinePopover({
  outline,
  onClose
}: {
  outline: CodeOutlineState
  onClose: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const jumpToLocation = useCodeIntelligenceStore((s) => s.jumpToLocation)
  const entries = useMemo(() => flattenOutline(outline.symbols), [outline.symbols])

  const jumpEntry = (entry: FlatOutlineEntry): void => {
    jumpToLocation({
      filePath: outline.filePath,
      workspace: outline.workspace,
      line: entry.symbol.selectionLine,
      column: entry.symbol.selectionColumn
    })
  }

  return (
    <div className="fixed inset-x-0 top-14 z-50 flex justify-center px-4">
      <CodeNavigationPicker
        panel={{
          'aria-label': t('auto.components.editor.codeIntelligence.goToSymbol', 'Go to Symbol'),
          'data-code-outline-popover': 'true',
          className:
            'flex w-[480px] max-w-full flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl'
        }}
        header={
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <ListTree className="size-3.5 text-primary" />
            <span>
              {t('auto.components.editor.codeIntelligence.fileStructure', 'File Structure')}
            </span>
            {outline.source !== 'openidea' && (
              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                {outline.source === 'lsp'
                  ? t('auto.components.editor.codeIntelligence.sourceLsp', 'LSP')
                  : t('auto.components.editor.codeIntelligence.sourceSyntax', 'Syntax')}
              </span>
            )}
          </div>
        }
        filterClassName="border-b border-border/60 px-3 py-2"
        filterPlaceholder={t(
          'auto.components.editor.codeIntelligence.filterSymbolsPlaceholder',
          'Filter symbols in current file...'
        )}
        listClassName="max-h-72 overflow-y-auto py-1 scrollbar-sleek"
        emptyMessage={t(
          'auto.components.editor.codeIntelligence.noSymbolsFound',
          'No symbols found in this file'
        )}
        items={entries}
        matches={matchesOutline}
        onClose={onClose}
        onPick={jumpEntry}
        renderItem={(entry, selected, events) => (
          <button
            key={`${entry.depth}:${entry.symbol.kind}:${entry.symbol.name}:${entry.symbol.line}:${entry.symbol.selectionColumn}`}
            type="button"
            {...events}
            style={{ paddingLeft: `${12 + entry.depth * 14}px` }}
            className={cn(
              'flex w-full items-center justify-between gap-2 pr-3 py-1.5 text-left text-xs transition-colors',
              selected ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded bg-muted px-1 py-0 font-mono text-[10px] text-muted-foreground">
                {entry.symbol.kind}
              </span>
              <span className="truncate font-mono font-medium text-foreground">
                {entry.symbol.name}
              </span>
              {entry.symbol.detail ? (
                <span className="truncate text-[11px] text-muted-foreground">
                  {entry.symbol.detail}
                </span>
              ) : null}
            </div>
            <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
              :{entry.symbol.line}
            </span>
          </button>
        )}
      />
    </div>
  )
}
