import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { getRepoIdFromWorktreeId, getRepoMainWorktreeId } from '../../../../../shared/worktree/id'
import { findIndexedRepoOwner } from './repo-owner-index'
import type { WorktreeRuntimeOwnerState } from './worktree-runtime-owner-state'

// A direct checkout owns the files on SSH and the chat on the desktop.
export function structuredChatWorkspaceHost(
  repos: WorktreeRuntimeOwnerState['repos'],
  worktreeId: string,
  chatHostId: ExecutionHostId
): ExecutionHostId {
  if (chatHostId !== LOCAL_EXECUTION_HOST_ID) {
    return chatHostId
  }
  const repo = findIndexedRepoOwner(repos, getRepoIdFromWorktreeId(worktreeId))
  return repo?.directSsh &&
    repo.executionHostId &&
    parseExecutionHostId(repo.executionHostId)?.kind === 'ssh' &&
    repo.path &&
    getRepoMainWorktreeId({ id: repo.id, path: repo.path }) === worktreeId
    ? repo.executionHostId
    : chatHostId
}
