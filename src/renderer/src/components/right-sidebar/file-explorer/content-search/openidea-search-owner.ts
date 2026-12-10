import { useAppStore } from '@/store/index'
import { translate } from '@/i18n/i18n'
import {
  createFileSearchResultOwner,
  isFileSearchResultOwnerCurrent,
  type FileSearchResultOwner
} from '@/lib/files/search/file-search-result-owner'
import { resolveEditorHost } from '@/lib/editor/file-operations/editor-language-host'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import {
  getExecutionHostIdForWorktree,
  runtimeEnvironmentIdOrLocalUnlessTwin
} from '@/lib/workspace/ownership/worktree-runtime-owner'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'

export function captureOpenIdeaSearchOwner(worktreeId: string): FileSearchResultOwner | null {
  const state = useAppStore.getState()
  if (state.activeWorktreeId !== worktreeId) {
    return null
  }
  const executionHostId = getExecutionHostIdForWorktree(state, worktreeId)
  const rootPath = state.getKnownWorktreeById(worktreeId, executionHostId)?.path
  return rootPath
    ? createFileSearchResultOwner(
        worktreeId,
        runtimeEnvironmentIdOrLocalUnlessTwin(state, worktreeId),
        { rootPath, executionHostId }
      )
    : null
}

export function openIdeaSearchScope(owner: FileSearchResultOwner) {
  const { rootPath: root, worktreeId } = owner
  const target =
    root &&
    resolveEditorHost({
      filePath: root,
      worktreeId,
      workspaceRoot: root,
      source: { runtimeEnvironmentId: owner.runtimeEnvironmentId }
    })
  if (!root || !target) {
    return null
  }
  const workspace: EditorSourceWorkspace = { worktreeId, root, target }
  const pairingRevision =
    target.kind === 'environment' ? getRuntimeEnvironmentRevision(target.environmentId) : undefined
  const worktree = toRuntimeWorktreeSelector(worktreeId)
  const isCurrent = () => {
    const current = captureOpenIdeaSearchOwner(worktreeId)
    return (
      (current &&
        isFileSearchResultOwnerCurrent(
          owner,
          worktreeId,
          current.rootPath ?? null,
          current.runtimeEnvironmentId,
          current.executionHostId ?? ''
        ) &&
        (target.kind === 'local' ||
          (pairingRevision !== undefined &&
            getRuntimeEnvironmentRevision(target.environmentId) === pairingRevision))) === true
    )
  }
  const assertCurrent = () => {
    if (!isCurrent()) {
      throw new Error(
        translate(
          'ideStructural.workspaceChanged',
          'The workspace connection changed. Run the search again.'
        )
      )
    }
  }
  async function request<T>(method: string, params: Record<string, unknown>, signal?: AbortSignal) {
    assertCurrent()
    const result = await callRuntimeRpc<T>(
      workspace.target,
      method,
      { worktree, ...params },
      {
        wake: false,
        expectedEnvironmentPairingRevision: pairingRevision,
        signal,
        timeoutMs: 40_000,
        beforeSend: assertCurrent
      }
    )
    assertCurrent()
    return result
  }
  return { owner, workspace, pairingRevision, worktree, isCurrent, assertCurrent, request }
}

export type OpenIdeaSearchScope = NonNullable<ReturnType<typeof openIdeaSearchScope>>
