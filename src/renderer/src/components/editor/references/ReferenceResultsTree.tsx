import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useWindowedCommandVirtualizer } from '@/lib/list-interaction/use-windowed-command-virtualizer'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { WorkspaceFileIcon } from '@/components/WorkspaceFileIcon'
import type { CodeLocation } from '@/store/code-intelligence/code-intelligence-types'
import {
  splitPathSegments,
  normalizeRuntimePathForComparison
} from '../../../../../shared/file-access/cross-platform-path'
import { compareFileNames } from '../../../../../shared/file-listing/file-name-sort'
import { workspaceReferenceRelativePath } from '@/store/code-intelligence/workspace-reference-search'

type FileGroup = {
  path: string
  absolutePath: string
  name: string
  directory: string
  locations: CodeLocation[]
}
type ReferenceRow =
  | { key: string; kind: 'file'; group: FileGroup }
  | { key: string; kind: 'reference'; location: CodeLocation }

export function referenceLocationKey(location: CodeLocation) {
  return JSON.stringify([location.filePath, location.line, location.column])
}

function fileGroups(root: string, locations: readonly CodeLocation[], filter: string) {
  const grouped = new Map<string, FileGroup>()
  const needle = filter.trim().toLowerCase()
  for (const location of locations) {
    const path = workspaceReferenceRelativePath(root, location.filePath)
    if (!path) {
      continue
    }
    const label = `${path}:${location.line}:${location.column}`.toLowerCase()
    if (needle && !label.includes(needle) && !location.preview?.toLowerCase().includes(needle)) {
      continue
    }
    const key = normalizeRuntimePathForComparison(location.filePath)
    let group = grouped.get(key)
    if (!group) {
      const segments = splitPathSegments(path, root)
      const name = segments.pop() ?? path
      group = {
        path,
        absolutePath: location.filePath,
        name,
        directory: segments.join('/'),
        locations: []
      }
      grouped.set(key, group)
    }
    group.locations.push(location)
  }
  return [...grouped.values()]
    .sort((a, b) => compareFileNames(a.path, b.path))
    .map((group) => ({
      ...group,
      locations: group.locations.sort((a, b) => a.line - b.line || a.column - b.column)
    }))
}

export function ReferenceResultsTree({
  root,
  locations,
  filter,
  selected,
  onPreview,
  onOpen
}: {
  root: string
  locations: readonly CodeLocation[]
  filter: string
  selected: CodeLocation | null
  onPreview: (location: CodeLocation) => void
  onOpen: (location: CodeLocation) => void
}) {
  const t = useTranslate()
  const base = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [active, setActive] = useState<string | null>(null)
  const groups = useMemo(() => fileGroups(root, locations, filter), [root, locations, filter])
  const rows = useMemo(() => {
    const result: ReferenceRow[] = []
    for (const group of groups) {
      result.push({ key: group.path, kind: 'file', group })
      if (!collapsed.has(group.path)) {
        result.push(
          ...group.locations.map((location) => ({
            key: referenceLocationKey(location),
            kind: 'reference' as const,
            location
          }))
        )
      }
    }
    return result
  }, [groups, collapsed])
  const activeIndex = Math.max(
    0,
    rows.findIndex((row) => row.key === active)
  )
  const itemKeys = useMemo(() => rows.map((row) => row.key), [rows])
  const {
    virtualItems: visible,
    scrollToIndex,
    totalSize
  } = useWindowedCommandVirtualizer({
    itemKeys,
    scrollElement: () => viewport.current,
    estimateSize: () => 24,
    activeIndex,
    overscan: 8,
    padding: { start: 0, end: 0 }
  })
  const selectedKey = selected && referenceLocationKey(selected)
  const rowId = (index: number) => `${base}-${index}`

  function toggle(path: string) {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (!next.delete(path)) {
        next.add(path)
      }
      return next
    })
  }

  function move(index: number) {
    const row = rows[index]
    if (row) {
      setActive(row.key)
      if (row.kind === 'reference') {
        onPreview(row.location)
      }
      scrollToIndex(index, { align: 'auto' })
    }
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey || !rows.length) {
      return
    }
    const row = rows[activeIndex]
    switch (event.key) {
      case 'ArrowDown':
        move(Math.min(rows.length - 1, activeIndex + 1))
        break
      case 'ArrowUp':
        move(Math.max(0, activeIndex - 1))
        break
      case 'Home':
        move(0)
        break
      case 'End':
        move(rows.length - 1)
        break
      case 'ArrowRight':
        if (row.kind === 'file') {
          if (collapsed.has(row.key)) {
            toggle(row.key)
          } else {
            move(activeIndex + 1)
          }
        }
        break
      case 'ArrowLeft':
        if (row.kind === 'file') {
          if (!collapsed.has(row.key)) {
            toggle(row.key)
          }
        } else {
          const parent = rows.findLastIndex(
            (item, index) => index < activeIndex && item.kind === 'file'
          )
          move(parent)
        }
        break
      case 'Enter':
      case ' ':
        if (row.kind === 'file') {
          toggle(row.key)
        } else if (event.key === 'Enter') {
          onOpen(row.location)
        } else {
          onPreview(row.location)
        }
        break
      default:
        return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  if (!rows.length) {
    return (
      <p className="p-3 text-xs text-muted-foreground">
        {t('ideReferences.noMatches', 'No matching references.')}
      </p>
    )
  }
  return (
    <div
      ref={viewport}
      role="tree"
      tabIndex={0}
      aria-label={t('ideReferences.results', 'Reference results')}
      aria-activedescendant={
        visible.some(({ index }) => index === activeIndex) ? rowId(activeIndex) : undefined
      }
      className="scrollbar-sleek group/tree min-h-0 min-w-0 overflow-auto focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-ring"
      onKeyDown={handleKey}
    >
      <div className="relative" style={{ height: totalSize }}>
        {visible.map(({ index, key, start, size }) => {
          const row = rows[index]
          const isFile = row.kind === 'file'
          const selected = selectedKey !== null && selectedKey === row.key
          const open = isFile && !collapsed.has(row.key)
          return (
            <div
              key={key}
              id={rowId(index)}
              role="treeitem"
              aria-level={isFile ? 1 : 2}
              aria-expanded={isFile ? open : undefined}
              aria-selected={isFile ? undefined : selected}
              data-current={selected ? 'true' : undefined}
              className={cn(
                'absolute inset-x-0 top-0 flex cursor-pointer items-center gap-1.5 px-2 text-xs hover:bg-accent',
                selected && 'bg-accent',
                index === activeIndex &&
                  'group-focus-visible/tree:ring-1 group-focus-visible/tree:ring-inset group-focus-visible/tree:ring-ring',
                !isFile && 'pl-8'
              )}
              style={{ height: size, transform: `translateY(${start}px)` }}
              onClick={() => {
                viewport.current?.focus({ preventScroll: true })
                setActive(row.key)
                if (row.kind === 'file') {
                  toggle(row.key)
                } else {
                  onPreview(row.location)
                }
              }}
              onDoubleClick={() => {
                if (row.kind === 'reference') {
                  onOpen(row.location)
                }
              }}
            >
              {row.kind === 'file' ? (
                <>
                  {open ? (
                    <ChevronDown className="size-3 shrink-0 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="size-3 shrink-0 text-muted-foreground" />
                  )}
                  <WorkspaceFileIcon path={row.group.absolutePath} />
                  <span className="shrink-0 max-w-[45%] truncate font-medium">
                    {row.group.name}
                  </span>
                  <span className="min-w-0 truncate text-muted-foreground" title={row.group.path}>
                    {row.group.directory}
                  </span>
                  <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
                    {row.group.locations.length}
                  </span>
                </>
              ) : (
                <>
                  <span className="shrink-0 font-mono tabular-nums">
                    {row.location.line}:{row.location.column}
                  </span>
                  {row.location.preview && (
                    <span className="truncate font-mono text-muted-foreground">
                      {row.location.preview}
                    </span>
                  )}
                </>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
