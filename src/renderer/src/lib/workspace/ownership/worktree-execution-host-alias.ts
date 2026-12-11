import type { Worktree } from '../../../../../shared/worktree/types'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { isSameOrLocalProxyExecutionHost } from '../../../../../shared/execution-host/local-proxy-runtime-environment'

export function isExecutionHostAliasForWorktree(
  executionHostId: ExecutionHostId,
  worktree: Pick<Worktree, 'hostId' | 'runtimeOwnerEnvironmentId'>
): boolean {
  const runtimeOwner = worktree.runtimeOwnerEnvironmentId?.trim()
  const worktreeHostId = worktree.hostId ?? LOCAL_EXECUTION_HOST_ID
  if (executionHostId === worktreeHostId) {
    return true
  }
  if (runtimeOwner) {
    return isSameOrLocalProxyExecutionHost(executionHostId, toRuntimeExecutionHostId(runtimeOwner))
  }
  return isSameOrLocalProxyExecutionHost(executionHostId, worktreeHostId)
}
