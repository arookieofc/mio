import { useRef } from 'react'
import { Check, Filter, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { NO_EXTENSION_KEY } from './combined-diff-file-tree-filter'

type FileTreeQueryProps = {
  query: string
  resultsId: string
  onQueryChange: (value: string) => void
  onFocusResults?: (input: HTMLInputElement) => void
}

function CombinedDiffFileTreeQuery({
  query,
  resultsId,
  onQueryChange,
  onFocusResults
}: FileTreeQueryProps): React.JSX.Element {
  const t = useTranslate()
  const inputRef = useRef<HTMLInputElement>(null)
  const filterLabel = t('combinedDiff.fileTree.filterFiles', 'Filter files')
  const clearLabel = t(
    'auto.components.right.sidebar.FileExplorerNameFilter.4d5a6b2a49',
    'Clear file filter'
  )
  const showClear = Boolean(onFocusResults && query)

  return (
    <div className="relative min-w-0 flex-1">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
      <Input
        ref={inputRef}
        aria-label={filterLabel}
        aria-controls={resultsId}
        value={query}
        onChange={(event) => onQueryChange(event.currentTarget.value)}
        onKeyDown={
          onFocusResults &&
          ((event) => {
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
              return
            }
            if (event.key === 'Enter' || event.key === 'ArrowDown') {
              event.preventDefault()
              event.stopPropagation()
              onFocusResults(event.currentTarget)
            } else if (event.key === 'Escape' && query) {
              event.preventDefault()
              event.stopPropagation()
              onQueryChange('')
            }
          })
        }
        placeholder={t('auto.components.editor.CombinedDiffFileTree.4cc7b83ffe', 'Filter files...')}
        spellCheck={onFocusResults ? false : undefined}
        adornment={showClear ? 'trailing' : undefined}
        density="compact"
        inset="leadingIcon"
        className="h-8"
      />
      {showClear && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="muted-field-icon"
              size="icon-xs"
              aria-label={clearLabel}
              className="absolute right-1 top-1/2 -translate-y-1/2"
              onClick={() => {
                onQueryChange('')
                inputRef.current?.focus()
              }}
            >
              <X aria-hidden="true" className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {clearLabel}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}

export function CombinedDiffFileTreeFilterControls({
  availableExtensions,
  excludedExtensions,
  includeViewed,
  onToggleExtension,
  onToggleViewed,
  onResetFilters,
  ...queryProps
}: FileTreeQueryProps & {
  availableExtensions: readonly string[]
  excludedExtensions: ReadonlySet<string>
  includeViewed: boolean
  onToggleExtension: (extension: string) => void
  onToggleViewed: () => void
  onResetFilters: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const hasFilters = excludedExtensions.size > 0 || !includeViewed || queryProps.query.trim() !== ''

  return (
    <div className="flex items-center gap-2 border-b border-border px-2 py-2">
      <CombinedDiffFileTreeQuery {...queryProps} />
      <Popover>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant={hasFilters ? 'outline-strong' : 'outline'}
            size="icon-sm"
            aria-label={t(
              'auto.components.editor.CombinedDiffFileTree.cd0e0ed79e',
              'Filter diff files'
            )}
          >
            <Filter className="size-3.5" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" side="bottom" sideOffset={6} className="w-56">
          <div className="border-b border-border px-3 py-2 text-xs font-semibold text-foreground">
            {t('auto.components.editor.CombinedDiffFileTree.c00020f081', 'File extensions')}
          </div>
          <div className="max-h-60 overflow-auto py-1 scrollbar-sleek">
            {availableExtensions.map((extension) => {
              const checked = !excludedExtensions.has(extension)
              return (
                <button
                  key={extension}
                  type="button"
                  className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground"
                  onClick={() => onToggleExtension(extension)}
                >
                  <Check
                    className={cn('size-3.5 shrink-0', checked ? 'opacity-100' : 'opacity-0')}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {extension === NO_EXTENSION_KEY
                      ? t('auto.components.editor.CombinedDiffViewer.noExtension', '(no extension)')
                      : extension}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="border-t border-border py-1">
            <button
              type="button"
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-accent hover:text-accent-foreground"
              onClick={onToggleViewed}
            >
              <Check
                className={cn('size-3.5 shrink-0', includeViewed ? 'opacity-100' : 'opacity-0')}
              />
              <span className="min-w-0 flex-1 truncate">
                {t('auto.components.editor.CombinedDiffFileTree.be119cb9d1', 'Viewed files')}
              </span>
            </button>
            {hasFilters && (
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                onClick={onResetFilters}
              >
                {t('auto.components.editor.CombinedDiffFileTree.eafe1aeb53', 'Reset filters')}
              </button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
