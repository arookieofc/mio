// Hoisting avoids per-comparison ICU construction (~14x cost); numeric collation costs ~5x bare localeCompare.
// Numeric order matches Finder/Explorer (99 before 100); pin en so local/remote processes agree regardless of LANG.
export const fileNameCollator = new Intl.Collator('en', { numeric: true })

export const DIR_ENTRY_ORDERS = [
  'folders-first-name',
  'folders-first-type',
  'folders-first-modified',
  'name',
  'type',
  'modified'
] as const
export type DirEntryOrder = (typeof DIR_ENTRY_ORDERS)[number]
export const DEFAULT_DIR_ENTRY_ORDER = DIR_ENTRY_ORDERS[0]
type DirEntryName = { name: string; isDirectory: boolean; modifiedAtMs?: number }

export function normalizeDirEntryOrder(value: unknown): DirEntryOrder {
  return DIR_ENTRY_ORDERS.find((order) => value === order) ?? DEFAULT_DIR_ENTRY_ORDER
}

export function dirEntryOrderUsesModifiedTime(order: DirEntryOrder | undefined): boolean {
  return order === 'modified' || order === 'folders-first-modified'
}

export function compareFileNames(a: string, b: string): number {
  const primary = fileNameCollator.compare(a, b)
  if (primary !== 0) {
    return primary
  }
  // Numeric ties (2 vs 02) need code-unit ordering to avoid readdir-dependent results.
  return a < b ? -1 : a > b ? 1 : 0
}

/** Directories-first, then natural name order — the File Explorer listing contract. */
export function compareDirEntries(a: DirEntryName, b: DirEntryName): number {
  if (a.isDirectory !== b.isDirectory) {
    return a.isDirectory ? -1 : 1
  }
  return compareFileNames(a.name, b.name)
}

function fileExtension({ name, isDirectory }: DirEntryName): string {
  const dot = name.lastIndexOf('.')
  return !isDirectory && dot > 0 ? name.slice(dot + 1).toLowerCase() : ''
}

export function dirEntryComparator(order: DirEntryOrder = DEFAULT_DIR_ENTRY_ORDER) {
  if (order === DEFAULT_DIR_ENTRY_ORDER) {
    return compareDirEntries
  }
  const foldersFirst = order.startsWith('folders-first-')
  const byType = order.endsWith('type')
  const byModified = dirEntryOrderUsesModifiedTime(order)
  return (a: DirEntryName, b: DirEntryName): number => {
    if (foldersFirst && a.isDirectory !== b.isDirectory) {
      return a.isDirectory ? -1 : 1
    }
    if (byModified && a.modifiedAtMs !== b.modifiedAtMs) {
      return (b.modifiedAtMs ?? -Infinity) - (a.modifiedAtMs ?? -Infinity)
    }
    return (
      (byType ? fileNameCollator.compare(fileExtension(a), fileExtension(b)) : 0) ||
      compareFileNames(a.name, b.name)
    )
  }
}

export function sortDirEntries<T extends DirEntryName>(entries: T[], order?: DirEntryOrder): T[] {
  return entries.sort(dirEntryComparator(order))
}
