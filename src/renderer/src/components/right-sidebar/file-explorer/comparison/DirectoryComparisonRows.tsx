import { useState, type JSX, type MouseEvent } from 'react'
import { ArrowUpRight, FileDiff, Link2 } from 'lucide-react'
import { WorkspaceFileIcon } from '@/components/WorkspaceFileIcon'
import { Button } from '@/components/ui/button'
import { TextTooltip } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import type {
  DirectoryCompareKind,
  DirectoryCompareRow
} from '../../../../../../shared/rpc-contract/editor/openidea-directory-compare'

const PAGE_SIZE = 150

export function DirectoryComparisonRows({
  rows,
  onActivate
}: {
  rows: DirectoryCompareRow[]
  onActivate: (row: DirectoryCompareRow, compare: boolean, trigger: HTMLButtonElement) => void
}): JSX.Element {
  const t = useTranslate()
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const labels = {
    different: t('directoryCompare.different', 'Different'),
    leftOnly: t('directoryCompare.leftOnly', 'Only on left'),
    rightOnly: t('directoryCompare.rightOnly', 'Only on right'),
    equal: t('directoryCompare.equal', 'Identical')
  }
  function rowKind(row: DirectoryCompareRow): DirectoryCompareKind | 'mismatch' {
    const { leftKind, rightKind } = row
    return leftKind && rightKind && leftKind !== rightKind
      ? 'mismatch'
      : (leftKind ?? rightKind ?? 'file')
  }
  function activate(
    event: MouseEvent<HTMLButtonElement>,
    row: DirectoryCompareRow,
    compare: boolean
  ) {
    onActivate(row, compare, event.currentTarget)
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto scrollbar-sleek">
      <ul className="divide-y divide-border/60">
        {rows.slice(0, visibleCount).map((row) => {
          const kind = rowKind(row)
          const compare = row.leftKind === 'file' && row.rightKind === 'file'
          const canOpen = row.leftKind === 'file' || row.rightKind === 'file'
          const status =
            kind === 'mismatch'
              ? t('directoryCompare.typeChanged', 'Type changed')
              : labels[row.status]
          const actionLabel = compare
            ? t('directoryCompare.diffPath', 'Compare {{path}}', { path: row.path })
            : t('directoryCompare.openPath', 'Open {{path}}', { path: row.path })
          return (
            <li key={row.path} className="flex min-w-0 items-center gap-2 px-4 py-1">
              {kind === 'symlink' ? (
                <Link2 aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              ) : (
                <WorkspaceFileIcon path={row.path} directory={kind === 'dir'} />
              )}
              <TextTooltip text={row.path}>
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{row.path}</span>
              </TextTooltip>
              <span className="shrink-0 text-xs text-muted-foreground">{status}</span>
              {canOpen ? (
                <TextTooltip text={actionLabel}>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={actionLabel}
                    onClick={(event) => activate(event, row, compare)}
                  >
                    {compare ? (
                      <FileDiff aria-hidden="true" />
                    ) : (
                      <ArrowUpRight aria-hidden="true" />
                    )}
                  </Button>
                </TextTooltip>
              ) : (
                <span className="size-6 shrink-0" />
              )}
            </li>
          )
        })}
      </ul>
      {rows.length > visibleCount && (
        <div className="px-4 py-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
          >
            {t('directoryCompare.showMore', 'Show more')}
          </Button>
        </div>
      )}
    </div>
  )
}
