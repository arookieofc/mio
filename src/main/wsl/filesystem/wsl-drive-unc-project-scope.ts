import {
  getRepoExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../shared/execution-host/execution-host'
import { resolveFolderWorkspaceHost } from '../../../shared/folder-workspaces/folder-workspace-execution-host'
import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../shared/repository/repo-types'
import '../../../shared/file-access/cross-platform-path'
import '../../../shared/worktree/id'
import '../../../shared/file-access/wsl-paths'

import '../../persistence/moving-wsl-projects/manifest-scope/wsl-move-scope'
import './wsl-drive-unc-mounts'

type WslDriveUncScopeState = {
  repos: readonly Repo[]
  folderWorkspaces: readonly FolderWorkspace[]
  projectGroups: readonly ProjectGroup[]
}

/** A folder workspace row alone: another host may hold one with the same id. */
export function isLocalFolderWorkspace(
  state: Pick<WslDriveUncScopeState, 'repos' | 'projectGroups'>,
  workspace: FolderWorkspace
): boolean {
  return (
    resolveFolderWorkspaceHost(
      {
        repos: [...state.repos],
        projectGroups: [...state.projectGroups],
        folderWorkspaces: [workspace]
      },
      workspace.id
    ).kind === 'local'
  )
}

export function isLocalRepo(repo: Repo): boolean {
  return getRepoExecutionHostId(repo) === LOCAL_EXECUTION_HOST_ID
}
