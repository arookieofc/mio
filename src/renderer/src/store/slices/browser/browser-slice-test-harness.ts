import { vi, type Mock } from 'vitest'
import { create } from 'zustand'
import { createBrowserSlice } from './create-browser-slice'
import type { AppState } from '../../types'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  createCompatibleRuntimeStatusResponseIfNeeded,
  type RuntimeEnvironmentCallRequest
} from '../../../runtime/rpc/testing/runtime-compatibility-test-fixture'
import { clearRuntimeCompatibilityCache as clearRuntimeCompatibilityCacheForTests } from '../../../runtime/rpc/compatibility/runtime-compatibility-cache'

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

/** Mirrors the runtime-guard beforeEach: full mock reset plus the RPC transport bridge. */
export function resetBrowserRuntimeMocks(mocks: {
  runtimeEnvironmentCall: Mock
  runtimeEnvironmentTransportCall: Mock
  createWebRuntimeSessionBrowserTabMock: Mock
}): void {
  const { runtimeEnvironmentCall, runtimeEnvironmentTransportCall } = mocks
  vi.clearAllMocks()
  clearRuntimeCompatibilityCacheForTests()
  runtimeEnvironmentCall.mockReset()
  runtimeEnvironmentTransportCall.mockReset()
  mocks.createWebRuntimeSessionBrowserTabMock.mockReset()
  mocks.createWebRuntimeSessionBrowserTabMock.mockResolvedValue(true)
  runtimeEnvironmentTransportCall.mockImplementation((args: RuntimeEnvironmentCallRequest) => {
    return createCompatibleRuntimeStatusResponseIfNeeded(args) ?? runtimeEnvironmentCall(args)
  })
  runtimeEnvironmentCall.mockResolvedValue({ id: 'rpc-1', ok: true, result: {} })
}
