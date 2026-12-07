import { vi } from 'vitest'
import { create } from 'zustand'
import { createBrowserSlice } from './create-browser-slice'
import type { AppState } from '../../types'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'

export function createTestStore() {
  return create<AppState>()(
    (...a) =>
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: a partial store; browser actions touch only the fields seeded here.
      ({
        settings: { activeRuntimeEnvironmentId: null } as AppState['settings'],
        activeWorktreeId: 'wt-1',
        browserDefaultUrl: 'about:blank',
        unifiedTabsByWorktree: {},
        groupsByWorktree: {},
        layoutByWorktree: {},
        activeGroupIdByWorktree: {},
        tabBarOrderByWorktree: {},
        tabsByWorktree: {},
        openFiles: [],
        activeTabType: 'terminal',
        activeTabTypeByWorktree: {},
        worktreesByRepo: {},
        createUnifiedTab: vi.fn(),
        closeUnifiedTab: vi.fn(),
        activateTab: vi.fn(),
        setTabLabel: vi.fn(),
        recordFeatureInteraction: vi.fn(),
        updateSettings: vi.fn(async (updates: Partial<GlobalSettings>) =>
          a[0]((s) => ({ settings: { ...s.settings!, ...updates } }))
        ),
        ...createBrowserSlice(...a)
      }) as unknown as AppState
  )
}

export function runtimeStatuses(capabilities: string[]): AppState['runtimeStatusByEnvironmentId'] {
  return new Map([
    [
      'env-1',
      {
        status: { capabilities },
        checkedAt: 1
      }
    ]
  ]) as AppState['runtimeStatusByEnvironmentId']
}
