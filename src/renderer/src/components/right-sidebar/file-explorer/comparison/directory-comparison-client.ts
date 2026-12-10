import { translate as t } from '@/i18n/i18n'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { relativePathInsideRoot } from '../../../../../../shared/file-access/cross-platform-path'
import type {
  DirectoryCompareMode,
  DirectoryCompareResult
} from '../../../../../../shared/rpc-contract/editor/openidea-directory-compare'
import { captureFileExplorerOperationGuard } from '../navigation/file-explorer-operation-owner'
import type { TreeNode } from '../tree/file-explorer-types'
import type { FileExplorerComparisonRequest } from './file-explorer-comparison-request'

export async function readDirectoryComparison(
  { root, worktreeId, nodes }: FileExplorerComparisonRequest,
  mode: DirectoryCompareMode,
  signal: AbortSignal
) {
  const guards = nodes.map((node) =>
    captureFileExplorerOperationGuard(worktreeId, node.operationOwner)
  )
  const assertCurrent = () => {
    for (const guard of guards) {
      guard.assertCurrent()
    }
  }
  const { target, expectedExecutionHostId } = guards[0].route
  if (expectedExecutionHostId !== 'local') {
    return { kind: 'unavailable' } as const
  }
  const [left, right] = nodes.map((node) => relativePathInsideRoot(root, node.path))
  if (!left || !right) {
    throw new Error(t('directoryCompare.scope', 'Select two folders inside this workspace.'))
  }
  assertCurrent()
  const options = {
    expectedEnvironmentPairingRevision:
      target.kind === 'environment'
        ? getRuntimeEnvironmentRevision(target.environmentId)
        : undefined,
    beforeSend: assertCurrent,
    signal,
    wake: true
  }
  const status = await callRuntimeRpc<{ configured: boolean; directoryCompareProtocol?: number }>(
    target,
    'editor.openIdeaStatus',
    {},
    options
  )
  if (!status.configured || status.directoryCompareProtocol !== 1) {
    return { kind: 'unavailable' } as const
  }
  const result = await callRuntimeRpc<DirectoryCompareResult>(
    target,
    'editor.compareDirectories',
    { worktree: toRuntimeWorktreeSelector(worktreeId), expectedRoot: root, left, right, mode },
    { ...options, timeoutMs: 45_000 }
  )
  assertCurrent()
  return result.kind === 'compared' ? { ...result, assertCurrent } : result
}

/** IPC directory entries have forward-slash components on every platform. */
export function childComparisonNode(folder: TreeNode, path: string, root: string): TreeNode | null {
  if (
    !path ||
    path.includes('\0') ||
    path.split('/').some((part) => !part || part === '.' || part === '..')
  ) {
    return null
  }
  const absolute = `${folder.path.replace(/\/$/, '')}/${path}`
  const relativePath = relativePathInsideRoot(root, absolute)
  if (!relativePath || relativePathInsideRoot(folder.path, absolute) !== path) {
    return null
  }
  return {
    name: path.slice(path.lastIndexOf('/') + 1),
    path: absolute,
    relativePath,
    isDirectory: false,
    depth: folder.depth + path.split('/').length,
    operationOwner: folder.operationOwner
  }
}
