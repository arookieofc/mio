// Load each renderer client OS against a real one-workspace store; suites own their vi.mock declarations.
import { useStore } from 'zustand'
import {
  LAUNCH_FOLDER_ID,
  LAUNCH_REPO_ID,
  launchWorkspaceId
} from '../../../../../../shared/agent-launch/fixtures/launch-parity-window-request.test-fixture'
import type { LaunchWorkspace } from '../../../../../../shared/agent-launch/fixtures/launch-parity-window-request.test-fixture'
import type * as StoreHelpersNamespace from '@/store/testing/app-store-test-fixture'

type StoreHelpers = typeof StoreHelpersNamespace
export type LaunchTestStore = ReturnType<StoreHelpers['createTestStore']>

/** Hoist with vi.hoisted so the `@/store` mock and the suite share the live store. */
export type LaunchStoreHolder = { store: LaunchTestStore | null }

export function launchStoreModuleMock(holder: LaunchStoreHolder): Record<string, unknown> {
  const live = (): LaunchTestStore => {
    if (!holder.store) {
      throw new Error('launch-parity store not seeded')
    }
    return holder.store
  }
  return {
    useAppStore: Object.assign(
      <T>(selector: (state: ReturnType<LaunchTestStore['getState']>) => T): T =>
        useStore(live(), selector),
      {
        getState: () => live().getState(),
        setState: (...args: Parameters<LaunchTestStore['setState']>) => live().setState(...args),
        subscribe: (...args: Parameters<LaunchTestStore['subscribe']>) => live().subscribe(...args)
      }
    )
  }
}

export function launchWorkspaceState(
  workspace: LaunchWorkspace,
  settings: Record<string, unknown>
): Record<string, unknown> {
  const repoPath = workspace.kind === 'repo' ? workspace.path : workspace.repoPath
  const repo = repoPath
    ? {
        id: LAUNCH_REPO_ID,
        path: repoPath,
        displayName: 'repo',
        badgeColor: '#000000',
        addedAt: 0,
        kind: 'git',
        connectionId: null,
        executionHostId: 'local'
      }
    : null
  const worktree = {
    id: `${LAUNCH_REPO_ID}::${repoPath}`,
    repoId: LAUNCH_REPO_ID,
    path: repoPath,
    hostId: 'local',
    head: 'abc',
    branch: 'refs/heads/main',
    isBare: false,
    isMainWorktree: true,
    displayName: 'wt',
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: 0,
    lastActivityAt: 0
  }
  return {
    settings,
    repos: repo ? [repo] : [],
    projects: repo
      ? [
          {
            id: LAUNCH_REPO_ID,
            displayName: 'repo',
            badgeColor: '#000000',
            sourceRepoIds: [LAUNCH_REPO_ID],
            createdAt: 0,
            updatedAt: 0,
            ...(workspace.projectRuntime
              ? { localWindowsRuntimePreference: workspace.projectRuntime }
              : {})
          }
        ]
      : [],
    worktreesByRepo: repo ? { [LAUNCH_REPO_ID]: [worktree] } : {},
    folderWorkspaces:
      workspace.kind === 'folder'
        ? [
            {
              id: LAUNCH_FOLDER_ID.slice('folder:'.length),
              projectGroupId: 'pg-1',
              name: 'folder',
              folderPath: workspace.path,
              connectionId: null,
              linkedTask: null,
              comment: '',
              isArchived: false,
              isUnread: false,
              isPinned: false,
              sortOrder: 0,
              lastActivityAt: 0,
              createdAt: 0,
              updatedAt: 0
            }
          ]
        : [],
    projectGroups: [{ id: 'pg-1', name: 'group', parentPath: null, parentGroupId: null }],
    activeWorktreeId: launchWorkspaceId(workspace)
  }
}
