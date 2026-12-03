import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { useAppStore } from '@/store'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import {
  getFileExplorerOperationOwnerFromState,
  getFileExplorerOperationRoute
} from '@/components/right-sidebar/file-explorer/navigation/file-explorer-operation-owner'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'

export function editorWorkspaceClient(
  worktreeId: string,
  hostId: ExecutionHostId,
  modal: 'project-run' | 'project-tools' | 'project-problems'
) {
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
  if (
    modal !== 'project-run' &&
    target.kind === 'environment' &&
    state.modalData.pairingRevision !== revision
  ) {
    return null
  }
  const sourceTestHandle = modal === 'project-run' ? state.modalData.sourceTestHandle : undefined
  const assertCurrent = () => {
    const current = useAppStore.getState()
    if (
      current.activeModal !== modal ||
      current.modalData.worktreeId !== worktreeId ||
      current.modalData.hostId !== hostId ||
      (modal === 'project-run' && current.modalData.sourceTestHandle !== sourceTestHandle) ||
      current.getKnownWorktreeById(worktreeId, hostId)?.path !== root ||
      JSON.stringify(getFileExplorerOperationOwnerFromState(current, worktreeId, hostId)) !==
        JSON.stringify(owner) ||
      (target.kind === 'environment' &&
        getRuntimeEnvironmentRevision(target.environmentId) !== revision)
    ) {
      throw new Error('The workspace connection changed. Reopen the workspace dialog.')
    }
  }
  async function request<T>(method: string, params: Record<string, unknown>) {
    assertCurrent()
    const result = await callRuntimeRpc<T>(
      target,
      method,
      { ...params, worktree: toRuntimeWorktreeSelector(worktreeId) },
      { expectedEnvironmentPairingRevision: revision, wake: false, beforeSend: assertCurrent }
    )
    assertCurrent()
    return result
  }
  return {
    workspace,
    pairingRevision: revision,
    assertCurrent,
    request,
    trust: (expectedRoot: string) => request('editor.trustRunProject', { expectedRoot })
  }
}
