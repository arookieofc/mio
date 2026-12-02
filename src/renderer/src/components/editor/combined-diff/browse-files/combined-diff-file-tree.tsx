import React from 'react'
import { PanelLeftClose } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  getCombinedDiffFileTreeEntriesMatchingStaticFilters,
  getEntryExtension
} from './combined-diff-file-tree-filter'
import type {
  CombinedDiffFileTreeEntry,
  CombinedDiffFileTreeMode
} from '../resolve-changes/combined-diff-section-identity'
import { CombinedDiffFileTreeFilterControls } from './combined-diff-file-tree-filter-controls'
import {
  CombinedDiffFileTreeRows,
  type CombinedDiffFileTreeRowsHandle
} from './combined-diff-file-tree-rows'
import { useCombinedDiffFileTreeResize } from './use-combined-diff-file-tree-resize'
import { useTranslate } from '@/i18n/use-translate'
import {
  buildCombinedDiffBranchTreeRoots,
  buildCombinedDiffUncommittedTreeGroups,
  flattenCombinedDiffTreeRoots,
  getViewedCombinedDiffTreeVisibility,
  type CombinedDiffTreeGroup,
  type CombinedDiffTreeNode
} from './combined-diff-file-tree-model'

// Collapsed panels use stable empty inputs to skip hidden tree construction and flattening.
const EMPTY_TREE_ENTRIES: readonly CombinedDiffFileTreeEntry[] = Object.freeze([])
const EMPTY_TREE_EXTENSIONS: readonly string[] = Object.freeze([])
const EMPTY_UNCOMMITTED_TREE_GROUPS: CombinedDiffTreeGroup[] = []
const EMPTY_TREE_ROOTS: CombinedDiffTreeNode[] = []
const EMPTY_TREE_ROWS: CombinedDiffTreeNode[] = []
const EMPTY_COLLAPSED_DIRECTORIES: ReadonlySet<string> = new Set()

export function CombinedDiffFileTree({
  mode,
  worktreePath,
  sourceWorkspaceId,
  entries,
  sectionIndexByKey,
  activeSectionKey,
  viewedSectionKeys,
  collapsed,
  onCollapsedChange,
  onNavigate
}: {
  mode: CombinedDiffFileTreeMode
  worktreePath: string
  sourceWorkspaceId?: string
  entries: readonly CombinedDiffFileTreeEntry[]
  sectionIndexByKey: ReadonlyMap<string, number>
  activeSectionKey: string | null
  viewedSectionKeys: ReadonlySet<string>
  collapsed: boolean
  onCollapsedChange: (collapsed: boolean) => void
  onNavigate: (entry: CombinedDiffFileTreeEntry) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  // Hosted reviews use commit entries without a backing source workspace.
  const isGitHubReview = mode === 'commit' && sourceWorkspaceId === undefined
  const resultsId = React.useId()
  const reviewResultsRef = React.useRef<CombinedDiffFileTreeRowsHandle>(null)
  const [browseCollapsedKeys, setBrowseCollapsedKeys] = React.useState(EMPTY_COLLAPSED_DIRECTORIES)
  const [filterCollapsedKeys, setFilterCollapsedKeys] = React.useState(EMPTY_COLLAPSED_DIRECTORIES)
  const [query, setQuery] = React.useState('')
  const isFilteringPaths = isGitHubReview && query.trim() !== ''
  const collapsedDirectoryKeys = isFilteringPaths ? filterCollapsedKeys : browseCollapsedKeys
  const setCollapsedDirectoryKeys = isFilteringPaths
    ? setFilterCollapsedKeys
    : setBrowseCollapsedKeys
  const [excludedExtensions, setExcludedExtensions] = React.useState<Set<string>>(() => new Set())
  const [includeViewed, setIncludeViewed] = React.useState(true)
  // Use state so virtualized lists receive the scroller on their first mount.
  const [listScrollElement, setListScrollElement] = React.useState<HTMLDivElement | null>(null)
  const { handleResizeKeyDown, handleResizeStart, maxWidth, minWidth, treeRef, width } =
    useCombinedDiffFileTreeResize(collapsed)
  const toggleDirectory = React.useCallback(
    (key: string) => {
      setCollapsedDirectoryKeys((prev) => {
        const next = new Set(prev)
        if (next.has(key)) {
          next.delete(key)
        } else {
          next.add(key)
        }
        return next
      })
    },
    [setCollapsedDirectoryKeys]
  )
  const changeQuery = React.useCallback(
    (value: string) => {
      setQuery(value)
      if (isGitHubReview) {
        setFilterCollapsedKeys(EMPTY_COLLAPSED_DIRECTORIES)
        listScrollElement?.scrollTo({ top: 0 })
      }
    },
    [isGitHubReview, listScrollElement]
  )

  const availableExtensions = React.useMemo(
    () =>
      collapsed
        ? EMPTY_TREE_EXTENSIONS
        : Array.from(new Set(entries.map(getEntryExtension))).sort(),
    [collapsed, entries]
  )
  // Apply viewed/loading changes as an overlay without rebuilding path filters or tree structure.
  const structurallyFilteredEntries = React.useMemo(
    () =>
      collapsed
        ? EMPTY_TREE_ENTRIES
        : getCombinedDiffFileTreeEntriesMatchingStaticFilters({
            entries,
            query,
            excludedExtensions,
            matchPathsOnly: isGitHubReview
          }),
    [collapsed, entries, excludedExtensions, isGitHubReview, query]
  )
  const toggleExtension = React.useCallback((extension: string) => {
    setExcludedExtensions((prev) => {
      const next = new Set(prev)
      if (next.has(extension)) {
        next.delete(extension)
      } else {
        next.add(extension)
      }
      return next
    })
  }, [])
  const resetFilters = React.useCallback(() => {
    changeQuery('')
    setExcludedExtensions(new Set())
    setIncludeViewed(true)
  }, [changeQuery])

  const uncommittedTreeGroups = React.useMemo(
    () =>
      !collapsed && (mode === 'all' || mode === 'uncommitted')
        ? buildCombinedDiffUncommittedTreeGroups(structurallyFilteredEntries)
        : EMPTY_UNCOMMITTED_TREE_GROUPS,
    [collapsed, mode, structurallyFilteredEntries]
  )
  const branchTreeRoots = React.useMemo(
    () =>
      !collapsed && (mode === 'all' || mode === 'branch' || mode === 'commit')
        ? buildCombinedDiffBranchTreeRoots(mode, structurallyFilteredEntries)
        : EMPTY_TREE_ROOTS,
    [collapsed, mode, structurallyFilteredEntries]
  )
  // When viewed files are hidden, the visibility overlay replaces these rows; skip unused flattening.
  const uncommittedRowsByArea = React.useMemo(() => {
    const rowsByArea = new Map<string, CombinedDiffTreeNode[]>()
    if (collapsed || !includeViewed) {
      return rowsByArea
    }
    for (const group of uncommittedTreeGroups) {
      rowsByArea.set(group.area, flattenCombinedDiffTreeRoots(group.roots, collapsedDirectoryKeys))
    }
    return rowsByArea
  }, [collapsed, collapsedDirectoryKeys, includeViewed, uncommittedTreeGroups])
  const branchRows = React.useMemo(
    () =>
      !collapsed && includeViewed
        ? flattenCombinedDiffTreeRoots(branchTreeRoots, collapsedDirectoryKeys)
        : EMPTY_TREE_ROWS,
    [branchTreeRoots, collapsed, collapsedDirectoryKeys, includeViewed]
  )
  const uncommittedVisibleRowsByArea = React.useMemo(() => {
    if (collapsed || includeViewed) {
      return null
    }
    const rowsByArea = new Map<string, ReturnType<typeof getViewedCombinedDiffTreeVisibility>>()
    for (const group of uncommittedTreeGroups) {
      rowsByArea.set(
        group.area,
        getViewedCombinedDiffTreeVisibility({
          roots: group.roots,
          collapsedDirectoryKeys,
          mode,
          viewedSectionKeys
        })
      )
    }
    return rowsByArea
  }, [
    collapsed,
    collapsedDirectoryKeys,
    includeViewed,
    mode,
    uncommittedTreeGroups,
    viewedSectionKeys
  ])
  const branchVisibleRows = React.useMemo(
    () =>
      collapsed || includeViewed
        ? null
        : getViewedCombinedDiffTreeVisibility({
            roots: branchTreeRoots,
            collapsedDirectoryKeys,
            mode,
            viewedSectionKeys
          }),
    [branchTreeRoots, collapsed, collapsedDirectoryKeys, includeViewed, mode, viewedSectionKeys]
  )
  const visibleEntryCount = includeViewed
    ? structurallyFilteredEntries.length
    : (branchVisibleRows?.visibleFileCount ?? 0) +
      Array.from(uncommittedVisibleRowsByArea?.values() ?? []).reduce(
        (count, visibility) => count + visibility.visibleFileCount,
        0
      )

  if (collapsed) {
    return null
  }

  const sharedRowProps = {
    mode,
    worktreePath,
    sourceWorkspaceId,
    activeSectionKey,
    sectionIndexByKey,
    collapsedDirectoryKeys,
    scrollElement: listScrollElement,
    onToggleDirectory: toggleDirectory,
    onNavigate
  }

  return (
    // Bound height so the file list owns overflow; useSidebarResize owns width to prevent rerenders snapping an active drag.
    <aside
      ref={treeRef}
      className="relative flex min-h-0 shrink-0 flex-col overflow-hidden border-r border-border bg-background"
    >
      <div className="sticky top-0 z-20 shrink-0 bg-background">
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-1.5">
          <div
            id={`${resultsId}-heading`}
            className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {t('auto.components.editor.CombinedDiffFileTree.481e63ca52', 'Files')}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t(
              'auto.components.editor.CombinedDiffFileTree.21783df79f',
              'Collapse file tree'
            )}
            onClick={() => onCollapsedChange(true)}
          >
            <PanelLeftClose className="size-3.5" />
          </Button>
        </div>
        <CombinedDiffFileTreeFilterControls
          query={query}
          resultsId={resultsId}
          onQueryChange={changeQuery}
          onFocusResults={
            isGitHubReview
              ? (input) => reviewResultsRef.current?.focusFirstResult(input)
              : undefined
          }
          availableExtensions={availableExtensions}
          excludedExtensions={excludedExtensions}
          includeViewed={includeViewed}
          onToggleExtension={toggleExtension}
          onToggleViewed={() => setIncludeViewed((prev) => !prev)}
          onResetFilters={resetFilters}
        />
      </div>
      <div
        id={resultsId}
        ref={setListScrollElement}
        role="group"
        aria-labelledby={`${resultsId}-heading`}
        className="min-h-0 flex-1 overflow-auto py-1 scrollbar-sleek"
      >
        <div
          role="status"
          className={
            visibleEntryCount === 0
              ? 'px-3 py-6 text-center text-xs text-muted-foreground'
              : 'sr-only'
          }
        >
          {visibleEntryCount === 0
            ? t(
                'auto.components.editor.CombinedDiffFileTree.f984289373',
                'No files match the current filters.'
              )
            : null}
        </div>
        {visibleEntryCount === 0 ? null : mode === 'all' || mode === 'uncommitted' ? (
          <>
            {uncommittedTreeGroups.map((group) => {
              const rows =
                uncommittedVisibleRowsByArea?.get(group.area)?.rows ??
                uncommittedRowsByArea.get(group.area) ??
                []
              const visibleFileCounts = uncommittedVisibleRowsByArea?.get(
                group.area
              )?.visibleFileCounts
              if (rows.length === 0) {
                return null
              }
              return (
                <div key={group.area} className="py-1">
                  <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                    {group.label}
                  </div>
                  <CombinedDiffFileTreeRows
                    rows={rows}
                    visibleFileCounts={visibleFileCounts}
                    {...sharedRowProps}
                  />
                </div>
              )
            })}
            {mode === 'all' && (branchVisibleRows?.rows ?? branchRows).length > 0 ? (
              <div className="py-1">
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
                  {t(
                    'auto.components.editor.CombinedDiffFileTree.39b6b9e4e4',
                    'Committed on Branch'
                  )}
                </div>
                <CombinedDiffFileTreeRows
                  rows={branchVisibleRows?.rows ?? branchRows}
                  visibleFileCounts={branchVisibleRows?.visibleFileCounts}
                  {...sharedRowProps}
                />
              </div>
            ) : null}
          </>
        ) : (
          <CombinedDiffFileTreeRows
            ref={isGitHubReview ? reviewResultsRef : undefined}
            rows={branchVisibleRows?.rows ?? branchRows}
            visibleFileCounts={branchVisibleRows?.visibleFileCounts}
            {...sharedRowProps}
          />
        )}
      </div>
      <div
        role="separator"
        aria-label={t(
          'auto.components.editor.CombinedDiffFileTree.resizeFileTree',
          'Resize file tree'
        )}
        aria-orientation="vertical"
        aria-valuemax={Math.round(maxWidth)}
        aria-valuemin={Math.round(minWidth)}
        aria-valuenow={Math.round(width)}
        tabIndex={0}
        className="group absolute inset-y-0 right-0 z-30 w-1 cursor-col-resize outline-none focus-visible:ring-1 focus-visible:ring-ring"
        onMouseDown={handleResizeStart}
        onKeyDown={handleResizeKeyDown}
      >
        {/* Why: the aside clips the focus ring, so the divider line carries the focus state too. */}
        <div className="ml-auto h-full w-px bg-transparent transition-colors group-hover:bg-ring/50 group-active:bg-ring group-focus-visible:bg-ring" />
      </div>
    </aside>
  )
}
