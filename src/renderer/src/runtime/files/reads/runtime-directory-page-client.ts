import { readRuntimeStatuses } from '@/store/slices/runtime-status/views/runtime-status-owner'
import type { DirEntry } from '../../../../../shared/file-listing/directory-entry'
import {
  dirEntryPageAfter,
  type DirEntryCursor,
  type DirEntryPage
} from '../../../../../shared/file-listing/file-dir-page'
import {
  DEFAULT_DIR_ENTRY_ORDER,
  dirEntryOrderUsesModifiedTime,
  sortDirEntries,
  type DirEntryOrder
} from '../../../../../shared/file-listing/file-name-sort'
import {
  FILE_READ_DIR_MODIFIED_TIME_RUNTIME_CAPABILITY,
  FILE_READ_DIR_ORDER_RUNTIME_CAPABILITY,
  FILE_READ_DIR_PAGED_RUNTIME_CAPABILITY
} from '../../../../../shared/file-access/files-runtime-capabilities'
import { translate } from '@/i18n/i18n'
import {
  isRuntimeHostContactRevoked,
  lastVerifiedRuntimeStatus
} from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import type { RuntimeFileOperationArgs } from '../runtime-file-client-types'
import { getRemoteFileArgs } from '../runtime-file-routing'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'
import { readRuntimeDirectory } from './runtime-directory-read'

function directoryCapabilities(environmentId: string): readonly string[] {
  const entry = readRuntimeStatuses().get(environmentId)
  return isRuntimeHostContactRevoked(entry)
    ? []
    : (lastVerifiedRuntimeStatus(entry)?.capabilities ?? [])
}

function hostServesDirPages(environmentId: string): boolean {
  return directoryCapabilities(environmentId).includes(FILE_READ_DIR_PAGED_RUNTIME_CAPABILITY)
}

// Older hosts may return lexical order; the cursor needs the listing order.
function wholeFolderAfter(
  entries: DirEntry[],
  after: DirEntryCursor | undefined,
  order: DirEntryOrder
): DirEntryPage {
  const sorted = sortDirEntries([...entries], order)
  return dirEntryPageAfter(sorted, after, sorted.length, order)
}

export function runtimeDirectoryOrderSupported(
  context: RuntimeFileOperationArgs,
  dirPath: string,
  order: DirEntryOrder
): boolean {
  const remoteArgs = getRemoteFileArgs(context, dirPath)
  const byModifiedTime = dirEntryOrderUsesModifiedTime(order)
  if (!remoteArgs) {
    return !byModifiedTime || !context.connectionId
  }
  const capabilities = directoryCapabilities(remoteArgs.target.environmentId)
  return (
    capabilities.includes(FILE_READ_DIR_ORDER_RUNTIME_CAPABILITY) &&
    (!byModifiedTime || capabilities.includes(FILE_READ_DIR_MODIFIED_TIME_RUNTIME_CAPABILITY))
  )
}

/** True where `dirPath` is on a remote server that serves folders in pages. */
export function runtimeDirectoryPagesSupported(
  context: RuntimeFileOperationArgs,
  dirPath: string
): boolean {
  const remoteArgs = getRemoteFileArgs(context, dirPath)
  return remoteArgs !== null && hostServesDirPages(remoteArgs.target.environmentId)
}

/**
 * One page of a remote server's folder. Where the folder is local, over SSH, or on a host too old
 * to page, it returns every entry after `after`, with `hasMore` false.
 */
export async function readRuntimeDirectoryPage(
  context: RuntimeFileOperationArgs,
  dirPath: string,
  page: { after?: DirEntryCursor; limit: number; order?: DirEntryOrder },
  options: { followSymlinks?: boolean; wakeWslDistro?: boolean } = {}
): Promise<DirEntryPage> {
  const remoteArgs = getRemoteFileArgs(context, dirPath)
  const order = page.order ?? DEFAULT_DIR_ENTRY_ORDER
  const byModifiedTime = dirEntryOrderUsesModifiedTime(order)
  if (!remoteArgs || !hostServesDirPages(remoteArgs.target.environmentId)) {
    return wholeFolderAfter(
      await readRuntimeDirectory(context, dirPath, {
        ...options,
        ...(byModifiedTime ? { includeModifiedTime: true } : {})
      }),
      page.after,
      order
    )
  }
  const result = await callRuntimeRpc<DirEntryPage | DirEntry[]>(
    remoteArgs.target,
    'files.readDir',
    {
      worktree: remoteArgs.worktreeSelector,
      relativePath: remoteArgs.relativePath,
      ...(options.followSymlinks === undefined ? {} : { followSymlinks: options.followSymlinks }),
      ...(page.after ? { after: page.after } : {}),
      ...(order === DEFAULT_DIR_ENTRY_ORDER ? {} : { order }),
      limit: page.limit
    },
    { timeoutMs: 15_000 }
  )
  // Why: a host replaced by an older build since its status was read ignores the page fields.
  if (Array.isArray(result) && !byModifiedTime) {
    return wholeFolderAfter(result, page.after, order)
  }
  if (Array.isArray(result) || (result.order ?? DEFAULT_DIR_ENTRY_ORDER) !== order) {
    throw new Error(
      translate(
        'fileExplorerSort.pageUnavailable',
        'The host returned a different folder order. Refresh the Explorer and try again.'
      )
    )
  }
  return result
}
