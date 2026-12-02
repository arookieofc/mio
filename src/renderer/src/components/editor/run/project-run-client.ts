import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { useAppStore } from '@/store'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type {
  OpenIdeaRunOperation,
  OpenIdeaRunResult
} from '../../../../../shared/rpc-contract/editor/openidea-run'
import {
  getFileExplorerOperationOwnerFromState,
  getFileExplorerOperationRoute
} from '@/components/right-sidebar/file-explorer/navigation/file-explorer-operation-owner'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'

export function projectRunClient(worktreeId: string, hostId: ExecutionHostId) {
  const state = useAppStore.getState()
  const owner = getFileExplorerOperationOwnerFromState(state, worktreeId, hostId)
  const route = getFileExplorerOperationRoute(owner)
  const root = state.getKnownWorktreeById(worktreeId, hostId)?.path
  if (!root || !route || route.expectedExecutionHostId !== 'local') {
    return null
  }
  const { target } = route
  const workspace: EditorSourceWorkspace = { worktreeId, root, target }
  const revision =
    target.kind === 'environment' ? getRuntimeEnvironmentRevision(target.environmentId) : undefined
  const assertCurrent = () => {
    const current = useAppStore.getState()
    if (
      current.activeModal !== 'project-run' ||
      current.modalData.worktreeId !== worktreeId ||
      current.modalData.hostId !== hostId ||
      current.getKnownWorktreeById(worktreeId, hostId)?.path !== root ||
      JSON.stringify(getFileExplorerOperationOwnerFromState(current, worktreeId, hostId)) !==
        JSON.stringify(owner) ||
      (target.kind === 'environment' &&
        getRuntimeEnvironmentRevision(target.environmentId) !== revision)
    ) {
      throw new Error('The workspace connection changed. Open Run and Test again.')
    }
  }
  return {
    workspace,
    assertCurrent,
    async trust(expectedRoot: string) {
      assertCurrent()
      await callRuntimeRpc(
        target,
        'editor.trustRunProject',
        { worktree: toRuntimeWorktreeSelector(worktreeId), expectedRoot },
        { expectedEnvironmentPairingRevision: revision, wake: false, beforeSend: assertCurrent }
      )
      assertCurrent()
    },
    async call(operation: OpenIdeaRunOperation) {
      assertCurrent()
      const result = await callRuntimeRpc<OpenIdeaRunResult>(
        target,
        'editor.projectRun',
        { worktree: toRuntimeWorktreeSelector(worktreeId), operation },
        { expectedEnvironmentPairingRevision: revision, wake: false, beforeSend: assertCurrent }
      )
      assertCurrent()
      return result
    }
  }
}
export type ProjectRunClient = NonNullable<ReturnType<typeof projectRunClient>>
