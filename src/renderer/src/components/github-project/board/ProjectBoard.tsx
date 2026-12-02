import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import ProjectBoardCard from './ProjectBoardCard'
import { ProjectItemsEmptyState } from '../view/ProjectViewStates'
import { chipStyle, singleSelectChipColors } from '../cells/project-cell-chip-colors'
import {
  buildBoardColumns,
  resolveBoardColumnField,
  type ProjectBoardColumn
} from '../../../../../shared/github/projects/project-board-columns'
import {
  EMPTY_PROJECT_GROUP_KEY,
  sortRows
} from '../../../../../shared/github/projects/project-group-sort'
import type {
  GitHubProjectFieldMutationValue,
  GitHubProjectRow,
  GitHubProjectTable
} from '../../../../../shared/github/projects/project-types'

const CARD_DRAG_MIME = 'application/x-orca-project-row'

type Props = {
  table: GitHubProjectTable
  onOpenDialog?: (row: GitHubProjectRow) => void
  onEditField?: (
    row: GitHubProjectRow,
    fieldId: string,
    value: GitHubProjectFieldMutationValue | null
  ) => void
  /** Show the caller’s table fallback when the view has no resolvable column field. */
  fallback: React.ReactNode
}

export default function ProjectBoard({
  table,
  onOpenDialog,
  onEditField,
  fallback
}: Props): React.JSX.Element {
  const t = useTranslate()
  const field = useMemo(() => resolveBoardColumnField(table.selectedView), [table.selectedView])
  const columns = useMemo(
    () =>
      field
        ? buildBoardColumns(field, sortRows(table, table.rows)).map((column) =>
            column.key === EMPTY_PROJECT_GROUP_KEY
              ? {
                  ...column,
                  label: t('projectBoard.noField', 'No {{field}}', { field: field.name })
                }
              : column
          )
        : [],
    [field, table, t]
  )
  const dropColumns = useMemo(
    () => columns.filter((column) => column.dropValue !== undefined),
    [columns]
  )
  const rowsById = useMemo(() => new Map(table.rows.map((row) => [row.id, row])), [table.rows])
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const pendingMoveFocus = useRef<string | null>(null)

  const fieldId = field?.id ?? null
  const moveRow = useCallback(
    (rowId: string, column: ProjectBoardColumn, restoreFocus = false): void => {
      const row = rowsById.get(rowId)
      // Deleted options and read-only buckets have no valid mutation target.
      if (
        !onEditField ||
        !row ||
        row.itemType === 'REDACTED' ||
        fieldId === null ||
        column.dropValue === undefined
      ) {
        return
      }
      const current = row.fieldValuesByFieldId[fieldId]
      const drop = column.dropValue
      const alreadyThere =
        drop === null
          ? current === undefined
          : drop.kind === 'single-select'
            ? current?.kind === 'single-select' && current.optionId === drop.optionId
            : drop.kind === 'iteration' &&
              current?.kind === 'iteration' &&
              current.iterationId === drop.iterationId
      if (!alreadyThere) {
        if (restoreFocus) {
          pendingMoveFocus.current = rowId
        }
        onEditField(row, fieldId, drop)
      }
    },
    [rowsById, fieldId, onEditField]
  )
  const moveFromMenu = useCallback(
    (rowId: string, column: ProjectBoardColumn): void => moveRow(rowId, column, true),
    [moveRow]
  )

  useEffect(() => {
    const rowId = pendingMoveFocus.current
    pendingMoveFocus.current = null
    const container = containerRef.current
    // Moving to a different column remounts the card and removes its menu trigger.
    if (!rowId || !container || document.activeElement !== document.body) {
      return
    }
    const card = container.querySelector<HTMLElement>(`[data-board-row-id="${CSS.escape(rowId)}"]`)
    const trigger = card?.querySelector<HTMLButtonElement>('[data-board-move-trigger]')
    const focusTarget = trigger ?? card ?? container
    focusTarget.focus()
  }, [columns])

  // Preload stops bubbling drops; commit from capture on the same document.
  useEffect(() => {
    const columnsByKey = new Map(columns.map((column) => [column.key, column]))
    const handleDocumentDrop = (event: DragEvent): void => {
      setDropTarget(null)
      const rowId = event.dataTransfer?.getData(CARD_DRAG_MIME)
      if (!rowId) {
        return
      }
      const target = event.target instanceof Element ? event.target : null
      const columnEl = target?.closest('[data-board-column-key]')
      if (!(columnEl instanceof HTMLElement) || !containerRef.current?.contains(columnEl)) {
        return
      }
      const column = columnsByKey.get(columnEl.dataset.boardColumnKey ?? '')
      if (!column) {
        return
      }
      event.preventDefault()
      moveRow(rowId, column)
    }
    // Esc and drops outside the board still clear the hover state.
    const handleDocumentDragEnd = (): void => setDropTarget(null)
    document.addEventListener('drop', handleDocumentDrop, true)
    document.addEventListener('dragend', handleDocumentDragEnd, true)
    return () => {
      document.removeEventListener('drop', handleDocumentDrop, true)
      document.removeEventListener('dragend', handleDocumentDragEnd, true)
    }
  }, [columns, moveRow])

  if (!field) {
    return (
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex-none border-b border-border/50 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
          {t(
            'projectBoard.noColumnField',
            'This board view has no single-select or iteration field to group by, so Orca is listing items instead.'
          )}
        </div>
        {fallback}
      </div>
    )
  }

  if (table.rows.length === 0) {
    return <ProjectItemsEmptyState filter={table.selectedView.filter} />
  }

  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
      <div
        ref={containerRef}
        role="region"
        aria-label={t('projectBoard.region', 'Project board')}
        tabIndex={0}
        className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-auto p-3 scrollbar-sleek focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none @xl:flex-row @xl:overflow-y-hidden"
      >
        {columns.map((column) => (
          <BoardColumn
            key={column.key}
            column={column}
            dropColumns={dropColumns}
            highlighted={dropTarget === column.key}
            onOpenDialog={onOpenDialog}
            onMove={onEditField ? moveFromMenu : undefined}
            onDragEnter={() => setDropTarget(column.key)}
            onDragLeave={() =>
              setDropTarget((current) => (current === column.key ? null : current))
            }
          />
        ))}
      </div>
    </div>
  )
}

function BoardColumn({
  column,
  dropColumns,
  highlighted,
  onOpenDialog,
  onMove,
  onDragEnter,
  onDragLeave
}: {
  column: ProjectBoardColumn
  dropColumns: readonly ProjectBoardColumn[]
  highlighted: boolean
  onOpenDialog?: (row: GitHubProjectRow) => void
  onMove?: (rowId: string, column: ProjectBoardColumn) => void
  onDragEnter: () => void
  onDragLeave: () => void
}): React.JSX.Element {
  const headingId = useId()
  const colors = column.color ? singleSelectChipColors(column.color) : null
  const destinationColumns = dropColumns.filter((target) => target.key !== column.key)
  const canDrop = onMove !== undefined && column.dropValue !== undefined
  return (
    <section
      data-testid={`board-column-${column.key}`}
      data-board-column-key={column.key}
      className={cn(
        'flex min-w-0 flex-none flex-col rounded-lg border bg-muted/20 @xl:min-h-0 @xl:w-72',
        highlighted && canDrop ? 'border-ring bg-accent/40' : 'border-border'
      )}
      onDragOver={(event) => {
        if (canDrop && event.dataTransfer.types.includes(CARD_DRAG_MIME)) {
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          onDragEnter()
        }
      }}
      onDragLeave={(event) => {
        if (
          !(event.relatedTarget instanceof Node) ||
          !event.currentTarget.contains(event.relatedTarget)
        ) {
          onDragLeave()
        }
      }}
    >
      <header className="flex min-h-10 flex-none items-center gap-2 border-b border-border px-3 py-2">
        {colors ? (
          <span
            aria-hidden="true"
            className="grid size-3.5 shrink-0 place-items-center rounded-full text-(--github-project-chip-fg-light) dark:text-(--github-project-chip-fg-dark)"
            style={chipStyle(colors)}
          >
            <span className="size-1.5 rounded-full bg-current" />
          </span>
        ) : null}
        <h2
          id={headingId}
          className="min-w-0 flex-1 text-sm leading-tight font-semibold wrap-anywhere"
        >
          {column.label}
        </h2>
        <Badge variant="secondary" className="min-w-6">
          <span className="tabular-nums">{column.rows.length}</span>
        </Badge>
      </header>
      <ul
        role="list"
        aria-labelledby={headingId}
        tabIndex={column.rows.length > 0 ? 0 : undefined}
        className="flex min-h-12 flex-col gap-2 rounded-b-lg p-2 scrollbar-sleek focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none @xl:min-h-0 @xl:flex-1 @xl:overflow-y-auto"
      >
        {column.rows.map((row) => (
          <ProjectBoardCard
            key={row.id}
            row={row}
            destinationColumns={destinationColumns}
            onOpenDialog={onOpenDialog ? () => onOpenDialog(row) : undefined}
            onMove={onMove ? (target) => onMove(row.id, target) : undefined}
            onDragStart={(event) => {
              event.dataTransfer.setData(CARD_DRAG_MIME, row.id)
              event.dataTransfer.effectAllowed = 'move'
            }}
          />
        ))}
      </ul>
    </section>
  )
}
