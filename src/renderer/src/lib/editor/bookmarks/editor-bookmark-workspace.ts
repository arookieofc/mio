import { useAppStore } from '@/store'
import type { AppState } from '@/store/types'
import { resolveSourceCopy } from '@/lib/workspace/ownership/workspace-copy-owner'
import {
  getFileExplorerOperationOwnerFromState,
  getFileExplorerOperationRoute,
  type FileExplorerOperationRoute
} from '@/components/right-sidebar/file-explorer/navigation/file-explorer-operation-owner'
import {
  authorityKey,
  hostAuthorityFromOperationRoute
} from '../../../../../shared/execution-host/host-authority'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import {
  normalizeRuntimePathForComparison,
  relativePathInsideRoot
} from '../../../../../shared/file-access/cross-platform-path'
import type { RuntimeFileOperationArgs } from '@/runtime/files/runtime-file-client-types'
import { updateEditorBookmarks } from '@/store/editor-bookmarks'
import { joinPath } from '@/lib/path'

type BookmarkRoute = Pick<RuntimeFileOperationArgs, 'target' | 'expectedExecutionHostId'>

function bookmarkAuthority(route: BookmarkRoute) {
  const owner = hostAuthorityFromOperationRoute({
    executionHostId: route.expectedExecutionHostId ?? null,
    runtimeEnvironmentId: route.target.kind === 'environment' ? route.target.environmentId : null
  })
  return owner && owner !== 'contradictory' ? authorityKey(owner) : null
}

function workspaceScope(worktreeId: string, root: string, owner: string) {
  return JSON.stringify([worktreeId, owner, normalizeRuntimePathForComparison(root)])
}

export function selectedBookmarkWorkspace(state: AppState = useAppStore.getState()) {
  const worktreeId = state.activeWorktreeId
  if (!worktreeId) {
    return null
  }
  const owner = getFileExplorerOperationOwnerFromState(state, worktreeId)
  const route = getFileExplorerOperationRoute(owner)
  const authority = route && bookmarkAuthority(route)
  if (!route || !authority) {
    return null
  }
  const executionHostId = bookmarkExecutionHostId(route)
  const workspace = state.getKnownWorktreeById(worktreeId, executionHostId)
  if (!workspace) {
    return null
  }
  return {
    scope: workspaceScope(worktreeId, workspace.path, authority),
    root: workspace.path,
    worktreeId,
    authority,
    owner
  }
}

export function bookmarkExecutionHostId(route: FileExplorerOperationRoute) {
  return route.expectedExecutionHostId?.startsWith('ssh:')
    ? route.expectedExecutionHostId
    : route.target.kind === 'environment'
      ? toRuntimeExecutionHostId(route.target.environmentId)
      : 'local'
}

export function bookmarkScopeForEditor(
  fileId: string,
  path: string,
  state: AppState = useAppStore.getState()
): string | null {
  const workspace = selectedBookmarkWorkspace(state)
  if (!workspace || !relativePathInsideRoot(workspace.root, path)) {
    return null
  }
  const file = state.openFiles.find((item) => item.id === fileId)
  if (
    !file ||
    file.worktreeId !== workspace.worktreeId ||
    file.filePath !== path ||
    file.mode !== 'edit' ||
    file.isUntitled ||
    file.terminalArtifactGrantId
  ) {
    return null
  }
  const copy = resolveSourceCopy(state, workspace.worktreeId, file)
  return copy.kind === 'resolved' && authorityKey(copy.owner) === workspace.authority
    ? workspace.scope
    : null
}

export function moveEditorBookmarks(
  route: BookmarkRoute,
  worktreeId: string,
  root: string,
  from: string,
  to: string
): void {
  const owner = bookmarkAuthority(route)
  if (!owner || !relativePathInsideRoot(root, from) || !relativePathInsideRoot(root, to)) {
    return
  }
  updateEditorBookmarks(workspaceScope(worktreeId, root, owner), (marks) => {
    let changed = false
    const moved = marks.map((mark) => {
      const relativePath = relativePathInsideRoot(from, mark.path)
      if (relativePath === null) {
        return mark
      }
      changed = true
      return { ...mark, path: relativePath ? joinPath(to, relativePath) : to }
    })
    return changed ? moved : marks
  })
}
