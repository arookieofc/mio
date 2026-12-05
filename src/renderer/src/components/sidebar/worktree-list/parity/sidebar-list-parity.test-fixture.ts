import type { HostSectionRow } from '../../../../../../shared/sidebar-list/hosts/host-section-rows'

/** Compare occurrence order, header counts/collapse, lineage and activation; omit client-specific presentation. */
export function projectParityRows(
  rows: readonly HostSectionRow[],
  activeRowKeys: ReadonlySet<string>
): string[] {
  return rows.flatMap((row): string[] => {
    switch (row.type) {
      case 'host-header':
        return [
          `HOST ${row.key} host=${row.hostId} label=${row.label} count=${row.count}${row.collapsed ? ' collapsed' : ''}`
        ]
      case 'header':
        return [
          `HEADER ${row.key} collapseKey=${row.collapseKey ?? '-'} label=${row.label ?? '-'} icon=${JSON.stringify(row.icon)} count=${row.count} hostId=${row.hostId ?? '-'} groupDepth=${row.projectGroupDepth ?? '-'}`
        ]
      case 'item':
        return [
          `ITEM ${row.rowKey} section=${row.sectionKey} depth=${row.depth}/${row.groupDepth} lineageKey=${row.lineageGroupKey ?? '-'}${row.lineageCollapsed ? ' lineageCollapsed' : ''} children=${row.lineageChildCount}${activeRowKeys.has(row.rowKey) ? ' ACTIVE' : ''}`
        ]
      case 'folder-workspace':
        return [
          `FOLDER ${row.key} group=${row.projectGroup.id} depth=${row.depth}/${row.groupDepth}${activeRowKeys.has(row.key) ? ' ACTIVE' : ''}`
        ]
      case 'pending-creation':
        return [`PENDING ${row.key}`]
      // Desktop-only cards: the feed never carries detected worktrees (see exclusions).
      case 'imported-worktrees-card':
      case 'new-external-worktrees-inbox':
        return []
    }
  })
}
