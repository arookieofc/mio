import { afterEach, describe, expect, it } from 'vitest'
import { createTestStore, seedStore } from '@/store/testing/app-store-test-fixture'
import { makeUnifiedTab } from '@/store/slices/tabs/tab-group.test-fixture'
import { isExecutionHostAliasForWorktree } from '@/lib/workspace/ownership/worktree-execution-host-alias'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { setLocalProxyRuntimeEnvironmentId } from '../../../../../shared/execution-host/local-proxy-runtime-environment'
import { resolveQualifiedFolderWorkspaceResult } from '../../../../../shared/folder-workspaces/folder-workspace-execution-host'
import { folderWorkspaceKey } from '../../../../../shared/workspace/identity/workspace-scope'
import { selectAllAgentPaneThreadStoreData } from '@/components/activity/threads/use-agent-pane-thread-store-data'
import { buildProjectSessionGroups } from './project-session-groups'
import { includeUnreportedSessionTabs } from './project-session-tabs'

describe('folder workspace local-proxy alias and sidebar session retention', () => {
  afterEach(() => {
    setLocalProxyRuntimeEnvironmentId(undefined)
  })

  it('matches local-owned requests to Tauri local-proxy folder workspaces while isolating remote runtimes', () => {
    setLocalProxyRuntimeEnvironmentId('web-local-proxy')
    const localProxyHost = toRuntimeExecutionHostId('web-local-proxy')
    const remoteHost = toRuntimeExecutionHostId('web-remote')
    const state = {
      projectGroups: [
        { id: 'grp-local', name: 'Notes', parentGroupId: null, executionHostId: localProxyHost },
        { id: 'grp-remote', name: 'Server', parentGroupId: null, executionHostId: remoteHost }
      ],
      folderWorkspaces: [
        {
          id: 'fw-local',
          projectGroupId: 'grp-local',
          folderPath: '/local/notes',
          executionHostId: localProxyHost
        },
        {
          id: 'fw-remote',
          projectGroupId: 'grp-remote',
          folderPath: '/srv/notes',
          executionHostId: remoteHost
        }
      ],
      repos: []
    }

    const localSelected = resolveQualifiedFolderWorkspaceResult(
      state,
      'fw-local',
      LOCAL_EXECUTION_HOST_ID
    )
    expect(localSelected.kind).toBe('selected')
    if (localSelected.kind === 'selected') {
      expect(localSelected.value.workspace.id).toBe('fw-local')
      expect(localSelected.value.hostId).toBe(localProxyHost)
    }

    const remoteRejected = resolveQualifiedFolderWorkspaceResult(
      state,
      'fw-remote',
      LOCAL_EXECUTION_HOST_ID
    )
    expect(remoteRejected.kind).toBe('missing')

    expect(
      isExecutionHostAliasForWorktree(LOCAL_EXECUTION_HOST_ID, {
        hostId: localProxyHost,
        runtimeOwnerEnvironmentId: 'web-local-proxy'
      })
    ).toBe(true)
    expect(
      isExecutionHostAliasForWorktree(LOCAL_EXECUTION_HOST_ID, {
        hostId: remoteHost,
        runtimeOwnerEnvironmentId: 'web-remote'
      })
    ).toBe(false)
    expect(
      isExecutionHostAliasForWorktree(localProxyHost, {
        hostId: LOCAL_EXECUTION_HOST_ID,
        runtimeOwnerEnvironmentId: 'web-remote'
      })
    ).toBe(false)
  })

  it('retains unreported local-owned chat tabs in non-bot local-proxy folder workspaces without leaking remote ones', () => {
    setLocalProxyRuntimeEnvironmentId('web-local-proxy')
    const localProxyHost = toRuntimeExecutionHostId('web-local-proxy')
    const remoteHost = toRuntimeExecutionHostId('web-remote')
    const localFolderKey = folderWorkspaceKey('fw-local')
    const remoteFolderKey = folderWorkspaceKey('fw-remote')

    const localChatTab = makeUnifiedTab({
      id: 'chat-local-1',
      entityId: 'session-local-1',
      groupId: 'g-1',
      worktreeId: localFolderKey,
      contentType: 'agent-session',
      agentSessionAgent: 'codex',
      executionHostId: LOCAL_EXECUTION_HOST_ID,
      label: 'Folder chat'
    })
    const mismatchedRemoteChatTab = makeUnifiedTab({
      id: 'chat-remote-1',
      entityId: 'session-remote-1',
      groupId: 'g-2',
      worktreeId: remoteFolderKey,
      contentType: 'agent-session',
      agentSessionAgent: 'codex',
      executionHostId: LOCAL_EXECUTION_HOST_ID,
      label: 'Wrong host chat'
    })

    const store = createTestStore()
    seedStore(store, {
      projectGroups: [
        {
          id: 'grp-local',
          name: 'Local Folder Project',
          parentPath: '/local/notes',
          parentGroupId: null,
          executionHostId: localProxyHost,
          createdFrom: 'manual',
          tabOrder: 0,
          isCollapsed: false,
          color: null,
          createdAt: 100,
          updatedAt: 100
        },
        {
          id: 'grp-remote',
          name: 'Remote Folder Project',
          parentPath: '/srv/notes',
          parentGroupId: null,
          executionHostId: remoteHost,
          createdFrom: 'manual',
          tabOrder: 1,
          isCollapsed: false,
          color: null,
          createdAt: 101,
          updatedAt: 101
        }
      ],
      folderWorkspaces: [
        {
          id: 'fw-local',
          projectGroupId: 'grp-local',
          name: 'Local Notes',
          folderPath: '/local/notes',
          executionHostId: localProxyHost,
          linkedTask: null,
          comment: '',
          isArchived: false,
          isUnread: false,
          isPinned: false,
          sortOrder: 0,
          lastActivityAt: 100,
          createdAt: 100,
          updatedAt: 100
        },
        {
          id: 'fw-remote',
          projectGroupId: 'grp-remote',
          name: 'Remote Notes',
          folderPath: '/srv/notes',
          executionHostId: remoteHost,
          linkedTask: null,
          comment: '',
          isArchived: false,
          isUnread: false,
          isPinned: false,
          sortOrder: 1,
          lastActivityAt: 101,
          createdAt: 101,
          updatedAt: 101
        }
      ],
      unifiedTabsByWorktree: {
        [localFolderKey]: [localChatTab],
        [remoteFolderKey]: [mismatchedRemoteChatTab]
      }
    })

    const state = store.getState()
    const threads = includeUnreportedSessionTabs(
      selectAllAgentPaneThreadStoreData(state),
      [],
      new Map()
    )

    expect(threads.map((thread) => thread.tab.id)).toEqual(['chat-local-1'])

    const groups = buildProjectSessionGroups(
      {
        repos: state.repos,
        projectGroups: state.projectGroups,
        folderWorkspaces: state.folderWorkspaces,
        defaultHostId: LOCAL_EXECUTION_HOST_ID
      },
      threads,
      '',
      [],
      localProxyHost
    )
    const localGroup = groups.find((group) => group.label === 'Local Folder Project')
    expect(localGroup?.threads.map((thread) => thread.tab.id)).toEqual(['chat-local-1'])
  })
})
