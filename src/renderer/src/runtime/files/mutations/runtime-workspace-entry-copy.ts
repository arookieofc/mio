import { relativePathInsideRoot } from '../../../../../shared/file-access/cross-platform-path'
import { toRuntimeWorktreeSelector } from '../../rpc/targets/runtime-worktree-selector'
import { isTauriNativeHost } from '@/web/tauri-native-host'
import { getTauriRuntimeEnvironmentId } from '@/web/tauri-runtime-startup'
import { callRuntimeRpc } from '../../rpc/calls/runtime-rpc-call'
import type { RuntimeFileOperationArgs } from '../runtime-file-client-types'
import { withSshMutationExpectation } from '../runtime-file-routing'
import { callRuntimeFileMutationWithCapabilities } from './runtime-file-mutation-rpc'

export async function copyRuntimeWorkspaceEntry(
  context: RuntimeFileOperationArgs,
  source: string,
  destination: string,
  sourceKind: 'file' | 'directory',
  beforeSend: () => void
): Promise<void> {
  const { worktreeId, worktreePath } = context
  const sourceRelativePath = worktreePath && relativePathInsideRoot(worktreePath, source)
  const destinationRelativePath = worktreePath && relativePathInsideRoot(worktreePath, destination)
  if (!worktreeId || !sourceRelativePath || !destinationRelativePath) {
    throw new Error('Workspace copy paths must be inside the owning workspace.')
  }
  const method = 'files.copyEntry'
  const timeoutMs = 10 * 60 * 1000
  const params = withSshMutationExpectation(context, {
    worktree: toRuntimeWorktreeSelector(worktreeId),
    expectedRoot: worktreePath,
    sourceRelativePath,
    destinationRelativePath,
    sourceKind
  })
  const environmentId =
    context.target.kind === 'environment'
      ? context.target.environmentId
      : getTauriRuntimeEnvironmentId()
  if (environmentId) {
    await callRuntimeFileMutationWithCapabilities(
      { kind: 'environment', environmentId },
      method,
      async () => ({ params }),
      timeoutMs,
      context.expectedEnvironmentPairingRevision,
      beforeSend
    )
    return
  }
  if (isTauriNativeHost()) {
    throw new Error('runtime_unavailable')
  }
  await callRuntimeRpc(context.target, method, params, { timeoutMs, beforeSend })
}
