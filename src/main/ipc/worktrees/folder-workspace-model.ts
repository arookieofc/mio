import { randomUUID } from 'node:crypto'
import type { Repo } from '../../../shared/repository/repo-types'
import {
  FOLDER_WORKSPACE_INSTANCE_SEPARATOR,
  getRepoMainWorktreeId
} from '../../../shared/worktree/id'

export {
  isFolderWorkspaceIdForRepo,
  mergeFolderWorkspace
} from '../../workspaces/catalog/folder-workspace-model'

export function getFolderWorkspaceRootId(repo: Repo): string {
  return getRepoMainWorktreeId(repo)
}

export function getFolderWorkspaceInstanceIdentity(repo: Repo, worktreeId: string): string {
  const prefix = `${getFolderWorkspaceRootId(repo)}${FOLDER_WORKSPACE_INSTANCE_SEPARATOR}`
  return worktreeId.startsWith(prefix) ? worktreeId.slice(prefix.length) : randomUUID()
}
