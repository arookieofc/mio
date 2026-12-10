import type { WorkspaceFileDragSource } from '@/lib/files/drop/workspace-file-drag'
import { getFileExplorerOperationExecutionHostId } from '../navigation/file-explorer-operation-owner'
import { parentDirForWatchPath } from '../watching/file-explorer-watch-path'
import type { FileExplorerRowProjection } from './file-explorer-row-projection'
import type { DirCache } from './file-explorer-types'

/** Collapsing or filtering a branch can hide a selected node without clearing its selection. */
export function getFileExplorerCachedNode(
  rowProjection: FileExplorerRowProjection,
  dirCache: Record<string, DirCache> | undefined,
  path: string
) {
  const visible = rowProjection.getRowByPath(path)
  if (visible?.operationOwner || !dirCache) {
    return visible
  }
  return (
    dirCache[parentDirForWatchPath(path)]?.children.find((child) => child.path === path) ?? visible
  )
}

/** Mixed-host drags have no single source owner. */
export function resolveFileExplorerDragSourceOwner(
  rowProjection: FileExplorerRowProjection,
  dirCache: Record<string, DirCache> | undefined,
  paths: readonly string[]
): Omit<WorkspaceFileDragSource, 'workspaceId'> | null {
  let sourceOwner: Omit<WorkspaceFileDragSource, 'workspaceId'> | null = null
  for (const path of paths) {
    const owner = getFileExplorerCachedNode(rowProjection, dirCache, path)?.operationOwner
    const executionHostId = getFileExplorerOperationExecutionHostId(owner)
    const runtimeEnvironmentId = owner?.kind === 'runtime' ? owner.environmentId : undefined
    if (
      !executionHostId ||
      (sourceOwner &&
        (executionHostId !== sourceOwner.executionHostId ||
          runtimeEnvironmentId !== sourceOwner.runtimeEnvironmentId))
    ) {
      return null
    }
    sourceOwner = { executionHostId, ...(runtimeEnvironmentId ? { runtimeEnvironmentId } : {}) }
  }
  return sourceOwner
}
