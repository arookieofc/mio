import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { useAppStore } from '@/store'
import { getActiveExecutionHostIdForWorktree } from '@/lib/workspace/ownership/unified-tab-host-ownership'
import { normalizeRuntimePathForComparison } from '../../../../../../shared/file-access/cross-platform-path'
import { toRuntimeExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type {
  OpenIdeaLibraryTreeOperation,
  OpenIdeaLibraryTreeResult
} from '../../../../../../shared/rpc-contract/editor/openidea-library-tree'

export type FileExplorerLibraryRequest = (
  operation: OpenIdeaLibraryTreeOperation
) => Promise<OpenIdeaLibraryTreeResult | null>

export function createFileExplorerLibraryRequest(
  workspace: EditorSourceWorkspace,
  pairingRevision?: number
): FileExplorerLibraryRequest {
  const { target, worktreeId, root } = workspace
  const executionHostId =
    target.kind === 'environment' ? toRuntimeExecutionHostId(target.environmentId) : 'local'
  const current = () => {
    const state = useAppStore.getState()
    const knownRoot = state.getKnownWorktreeById(worktreeId, executionHostId)?.path
    return (
      state.activeWorktreeId === worktreeId &&
      getActiveExecutionHostIdForWorktree(state, worktreeId) === executionHostId &&
      knownRoot !== undefined &&
      normalizeRuntimePathForComparison(knownRoot) === normalizeRuntimePathForComparison(root) &&
      (target.kind === 'local' ||
        (pairingRevision !== undefined &&
          getRuntimeEnvironmentRevision(target.environmentId) === pairingRevision))
    )
  }
  return async (operation) => {
    if (!current()) {
      return null
    }
    try {
      const reply = await callRuntimeRpc<OpenIdeaLibraryTreeResult>(
        target,
        'editor.libraryTree',
        { worktree: toRuntimeWorktreeSelector(worktreeId), operation },
        { wake: false, expectedEnvironmentPairingRevision: pairingRevision }
      )
      return current() ? reply : null
    } catch {
      return current() ? { kind: 'unavailable' } : null
    }
  }
}
