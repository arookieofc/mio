import type { DirEntry } from './directory-entry'
import { DEFAULT_DIR_ENTRY_ORDER, dirEntryComparator, type DirEntryOrder } from './file-name-sort'

/**
 * Where a page starts, including the sorting keys needed if the cursor entry was since deleted.
 */
export type DirEntryCursor = Pick<DirEntry, 'name' | 'isDirectory' | 'modifiedAtMs'>

export function dirEntryCursor({ name, isDirectory, modifiedAtMs }: DirEntry): DirEntryCursor {
  return { name, isDirectory, ...(modifiedAtMs === undefined ? {} : { modifiedAtMs }) }
}

/** One page of a folder's sorted listing; `total` counts the whole folder as listed for it. */
export type DirEntryPage = {
  entries: DirEntry[]
  total: number
  hasMore: boolean
  order?: DirEntryOrder
}

/** The index of the first entry of `sorted` strictly after `after`; 0 without a cursor. */
export function dirEntryIndexAfter(
  sorted: readonly DirEntry[],
  after: DirEntryCursor | undefined,
  order?: DirEntryOrder
): number {
  if (!after) {
    return 0
  }
  let low = 0
  let high = sorted.length
  const compare = dirEntryComparator(order)
  while (low < high) {
    const middle = (low + high) >>> 1
    if (compare(sorted[middle], after) <= 0) {
      low = middle + 1
    } else {
      high = middle
    }
  }
  return low
}

/** One page of an already sorted listing, from just after `after`. */
export function dirEntryPageAfter(
  sorted: readonly DirEntry[],
  after: DirEntryCursor | undefined,
  limit: number,
  order: DirEntryOrder = DEFAULT_DIR_ENTRY_ORDER
): DirEntryPage {
  const start = dirEntryIndexAfter(sorted, after, order)
  return {
    entries: sorted.slice(start, start + limit),
    total: sorted.length,
    hasMore: start + limit < sorted.length,
    ...(order === DEFAULT_DIR_ENTRY_ORDER ? {} : { order })
  }
}

const TOO_MANY_FOR_REMOTE = 'too many to list over a remote connection.'

/** Every host build refuses an unpaged listing past the reply budget with this wording. */
export function dirListingTooLargeForRemoteMessage(entryCount: number): string {
  return `This folder has ${entryCount.toLocaleString('en-US')} entries, ${TOO_MANY_FOR_REMOTE}`
}

export function isDirListingTooLargeForRemoteError(error: unknown): boolean {
  return error instanceof Error && error.message.endsWith(TOO_MANY_FOR_REMOTE)
}

/** The most entries a host returns in one page; even long names keep it far below a remote reply's cap. */
export const FILE_READ_DIR_MAX_PAGE_ENTRIES = 5_000
