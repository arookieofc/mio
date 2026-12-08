import type { Repo } from '../../../../shared/repository/repo-types'
import type { WorktreeMeta } from '../../../../shared/worktree/meta-types'
import type { Worktree } from '../../../../shared/worktree/types'
import {
  FOLDER_WORKSPACE_INSTANCE_SEPARATOR,
  getRepoMainWorktreeId
} from '../../../../shared/worktree/id'
import { normalizeWorkspaceCreatorProvenance } from '../../../../shared/workspace/identity/workspace-creator-provenance'
import { mergeFolderWorkspace } from '../../../workspaces/catalog/folder-workspace-model'

export { isFolderWorkspaceIdForRepo as isRuntimeFolderWorkspaceIdForRepo } from '../../../workspaces/catalog/folder-workspace-model'

export function getRuntimeFolderWorkspaceRootId(repo: Repo): string {
  return getRepoMainWorktreeId(repo)
}

export function getRuntimeFolderWorkspaceInstanceId(repo: Repo, instanceId: string): string {
  return `${getRuntimeFolderWorkspaceRootId(repo)}${FOLDER_WORKSPACE_INSTANCE_SEPARATOR}${instanceId}`
}

export function mergeRuntimeFolderWorkspace(
  repo: Repo,
  worktreeId: string,
  meta: Partial<WorktreeMeta>
): Worktree {
  const creatorProvenance = normalizeWorkspaceCreatorProvenance(meta.creatorProvenance)
  return mergeFolderWorkspace(repo, worktreeId, meta, creatorProvenance)
}
