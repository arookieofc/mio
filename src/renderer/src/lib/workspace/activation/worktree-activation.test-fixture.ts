import { afterEach } from 'vitest'
import { getDefaultSettings } from '../../../../../shared/mio-profiles/constants'
import { resetHookCommandDelayedDeliveryForTests } from '../creation/setup/hook-command-delayed-delivery'
import { useAppStore } from '@/store/index'

export type AppStoreState = ReturnType<typeof useAppStore.getState>

const initialTabsByWorktree = useAppStore.getState().tabsByWorktree
const initialWorktreesByRepo = useAppStore.getState().worktreesByRepo
const initialGetKnownWorktreeById = useAppStore.getState().getKnownWorktreeById
const initialPendingIssueCommandSplitByTabId =
  useAppStore.getState().pendingIssueCommandSplitByTabId

export function setLegacySetupScriptLaunchMode(
  mode: 'split-vertical' | 'split-horizontal' | 'new-tab' | null
): void {
  useAppStore.setState((state) => ({
    settings: { ...(state.settings ?? getDefaultSettings('')), setupScriptLaunchMode: mode }
  }))
}

/** Restores the module-level store slices these activation suites mutate. */
export function registerWorktreeActivationReset(): void {
  afterEach(() => {
    delete (globalThis as { __MIO_WEB_CLIENT__?: boolean }).__MIO_WEB_CLIENT__
    useAppStore.setState((state) => ({
      settings: state.settings
        ? { ...state.settings, activeRuntimeEnvironmentId: null }
        : ({ activeRuntimeEnvironmentId: null } as unknown as typeof state.settings)
    }))
    setLegacySetupScriptLaunchMode(null)
    resetHookCommandDelayedDeliveryForTests()
    useAppStore.setState({
      tabsByWorktree: initialTabsByWorktree,
      worktreesByRepo: initialWorktreesByRepo,
      getKnownWorktreeById: initialGetKnownWorktreeById,
      pendingIssueCommandSplitByTabId: initialPendingIssueCommandSplitByTabId
    } as Partial<AppStoreState>)
  })
}
