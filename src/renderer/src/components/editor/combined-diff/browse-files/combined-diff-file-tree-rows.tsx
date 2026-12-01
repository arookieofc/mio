import { useCallback, useImperativeHandle, useState } from 'react'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import {
  getCombinedDiffFileTreeSectionKey,
  type CombinedDiffFileTreeEntry,
  type CombinedDiffFileTreeMode
} from '../resolve-changes/combined-diff-section-identity'
import {
  CombinedDiffFileTreeRow,
  COMBINED_DIFF_TREE_ROW_HEIGHT_PX
} from './combined-diff-file-tree-row'
import type { CombinedDiffTreeNode } from './combined-diff-file-tree-model'

export type CombinedDiffFileTreeRowsHandle = {
  focusFirstResult: (input: HTMLInputElement) => void
}

/** Window large reviews; keep small trees in natural flow to preserve their markup. */
export function CombinedDiffFileTreeRows({
  ref,
  rows,
  mode,
  worktreePath,
  sourceWorkspaceId,
  activeSectionKey,
  sectionIndexByKey,
  collapsedDirectoryKeys,
  visibleFileCounts,
  scrollElement,
  onToggleDirectory,
  onNavigate
}: {
  ref?: React.Ref<CombinedDiffFileTreeRowsHandle>
  rows: readonly CombinedDiffTreeNode[]
  mode: CombinedDiffFileTreeMode
  worktreePath: string
  sourceWorkspaceId?: string
  activeSectionKey: string | null
  sectionIndexByKey: ReadonlyMap<string, number>
  collapsedDirectoryKeys: ReadonlySet<string>
  visibleFileCounts: ReadonlyMap<string, number> | undefined
  scrollElement: HTMLDivElement | null
  onToggleDirectory: (key: string) => void
  onNavigate: (entry: CombinedDiffFileTreeEntry) => void
}): React.JSX.Element {
  const [focusRequest, setFocusRequest] = useState<{
    key: string
    input: HTMLInputElement
  } | null>(null)
  useImperativeHandle(
    ref,
    () => ({
      focusFirstResult(input) {
        const firstResult =
          rows.find(
            (node) =>
              node.type === 'file' &&
              sectionIndexByKey.has(getCombinedDiffFileTreeSectionKey(mode, node.entry))
          ) ?? rows.find((node) => node.type === 'directory')
        if (firstResult) {
          setFocusRequest({ key: firstResult.key, input })
        }
      }
    }),
    [mode, rows, sectionIndexByKey]
  )
  const focusResultButton = useCallback(
    (button: HTMLButtonElement | null) => {
      if (button && button.ownerDocument.activeElement === focusRequest?.input) {
        button.focus()
      }
    },
    [focusRequest]
  )
  const releaseResultFocus = useCallback(() => setFocusRequest(null), [])

  return (
    <VirtualizedList
      rows={rows}
      scrollElement={scrollElement}
      estimateRowHeightPx={COMBINED_DIFF_TREE_ROW_HEIGHT_PX}
      activeRowKey={focusRequest?.key}
      getRowKey={(node) => node.key}
      renderRow={(node) => (
        <CombinedDiffFileTreeRow
          key={node.key}
          node={node}
          mode={mode}
          worktreePath={worktreePath}
          sourceWorkspaceId={sourceWorkspaceId}
          activeSectionKey={activeSectionKey}
          sectionIndexByKey={sectionIndexByKey}
          isCollapsed={collapsedDirectoryKeys.has(node.key)}
          visibleFileCount={visibleFileCounts?.get(node.key)}
          focusProps={
            focusRequest?.key === node.key
              ? { ref: focusResultButton, onBlur: releaseResultFocus }
              : undefined
          }
          onToggleDirectory={onToggleDirectory}
          onNavigate={onNavigate}
        />
      )}
    />
  )
}
