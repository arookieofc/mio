import type {
  ActivityThreadGroup,
  AgentPaneThread
} from '@/components/activity/threads/activity-thread-types'
import { getActivityThreadExecutionHostId } from '@/components/activity/thread-list/activity-thread-actions'
import type { AgentPaneThreadsStoreData } from '@/components/activity/threads/use-agent-pane-thread-store-data'
import { getRepoRowIdentity } from '@/store/repos/repo-host-identity'
import { isExecutionHostAliasForWorktree } from '@/lib/workspace/ownership/worktree-execution-host-alias'
import { selectFolderWorkspaces } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  getRepoExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import { getFolderWorkspaceHostId } from '../../../../../shared/folder-workspaces/folder-workspace-host-id'
import { isRepoHidden } from '../../../../../shared/project/catalog/hidden-projects'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { composeWorktreeHostIdentity } from '../../../../../shared/worktree/host-qualified-identity'

export type ProjectSessionTarget =
  | { kind: 'repo'; repo: Repo }
  | { kind: 'folder'; workspaceId: string; hostId: ExecutionHostId }

export type ProjectSessionGroup = ActivityThreadGroup & {
  path: string
  target?: ProjectSessionTarget
}

export function buildProjectSessionGroups(
  data: AgentPaneThreadsStoreData,
  threads: readonly AgentPaneThread[],
  query: string
): ProjectSessionGroup[] {
  const groups = new Map<string, ProjectSessionGroup>()
  for (const repo of data.repos) {
    if (isRepoHidden(repo)) {
      continue
    }
    const key = getRepoRowIdentity(repo)
    groups.set(key, {
      key,
      label: repo.displayName,
      path: repo.path,
      target: { kind: 'repo', repo },
      threads: []
    })
  }

  const folderGroupKeys = new Map<string, string>()
  const groupsByHost = new Map(
    (data.projectGroups ?? []).map((group) => [
      composeWorktreeHostIdentity(getRepoExecutionHostId(group), group.id),
      group
    ])
  )
  for (const folder of selectFolderWorkspaces(data)) {
    const hostId = getFolderWorkspaceHostId(folder, data.projectGroups ?? [])
    const workspaceId = folderWorkspaceKey(folder.id)
    const projectGroup = groupsByHost.get(
      composeWorktreeHostIdentity(hostId, folder.projectGroupId)
    )
    const key = JSON.stringify([
      'folder',
      hostId,
      folder.projectGroupId,
      normalizeRuntimePathForComparison(folder.folderPath)
    ])
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: projectGroup?.name ?? folder.name,
        path: folder.folderPath,
        threads: []
      })
    }
    const group = groups.get(key)!
    if (!group.target && !folder.isArchived) {
      group.target = { kind: 'folder', workspaceId, hostId }
    }
    folderGroupKeys.set(composeWorktreeHostIdentity(hostId, workspaceId), key)
  }

  for (const thread of threads) {
    const hostId = getActivityThreadExecutionHostId(thread, data.defaultHostId)
    const folderGroup = folderGroupKeys.get(composeWorktreeHostIdentity(hostId, thread.worktree.id))
    const repo = thread.repo
    const key =
      folderGroup ??
      (repo &&
      (getRepoExecutionHostId(repo) === hostId ||
        (thread.worktree.runtimeOwnerEnvironmentId &&
          isExecutionHostAliasForWorktree(getRepoExecutionHostId(repo), thread.worktree)))
        ? getRepoRowIdentity(repo)
        : null)
    if (key) {
      groups.get(key)?.threads.push(thread)
    }
  }

  const search = query.trim().toLowerCase()
  return [...groups.values()].filter(
    ({ label, path, threads: sessions, target }) =>
      sessions.length > 0 ||
      (target && (label.toLowerCase().includes(search) || path.toLowerCase().includes(search)))
  )
}
