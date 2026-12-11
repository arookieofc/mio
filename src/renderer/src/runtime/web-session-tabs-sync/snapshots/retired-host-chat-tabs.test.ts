import { expect, it } from 'vitest'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import {
  ENV,
  NOW,
  WT,
  makeSnapshot,
  makeState
} from '../testing/web-session-tabs-sync.test-fixture'
import { applyWebSessionTabsSnapshot } from './snapshot-api'

it('drops a replaced pairing’s chat when the current server is still recovering its own chats', () => {
  const chat = (id: string, executionHostId: Tab['executionHostId']): Tab => ({
    id,
    entityId: id,
    executionHostId,
    worktreeId: WT,
    groupId: 'group-1',
    contentType: 'agent-session',
    agentSessionAgent: 'codex',
    label: id,
    customLabel: null,
    color: null,
    sortOrder: 0,
    createdAt: NOW
  })
  const state = {
    ...makeState({
      unifiedTabsByWorktree: {
        [WT]: [
          chat('stale-chat', 'runtime:web-replaced'),
          chat('current-chat', 'runtime:web-env-1'),
          chat('compatible-chat', 'runtime:web-previous-id')
        ]
      },
      groupsByWorktree: {
        [WT]: [
          {
            id: 'group-1',
            worktreeId: WT,
            activeTabId: 'stale-chat',
            tabOrder: ['stale-chat', 'current-chat', 'compatible-chat']
          }
        ]
      },
      activeGroupIdByWorktree: { [WT]: 'group-1' }
    }),
    runtimeEnvironmentCatalogHydrated: true,
    runtimeEnvironmentCatalogSettled: true,
    runtimeEnvironments: [{ id: ENV, compatibleEnvironmentIds: ['web-previous-id'] }]
  }

  const patch = applyWebSessionTabsSnapshot(
    state,
    makeSnapshot([], { agentSessionsUnverifiable: true }),
    ENV,
    NOW
  )
  const next = { ...state, ...patch }

  expect(next.unifiedTabsByWorktree[WT]?.map((tab) => tab.id)).toEqual([
    'current-chat',
    'compatible-chat'
  ])
  expect(next.groupsByWorktree[WT]?.[0]?.tabOrder).toEqual(['current-chat', 'compatible-chat'])
})
