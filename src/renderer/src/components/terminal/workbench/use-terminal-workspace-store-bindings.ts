import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '../../../store/index'
import type { AppState } from '../../../store/types'
import { useActivityTerminalPortals } from '../../activity/terminal-portal/activity-terminal-portal'
import type { ActivityTerminalPortalTarget } from '../../activity/terminal-portal/activity-terminal-portal'
import type { TerminalWorkspaceFoundation } from './use-terminal-workspace-foundation'

const EMPTY_ACTIVE_TAB_ID_BY_WORKTREE: AppState['activeTabIdByWorktree'] = {}
const EMPTY_BROWSER_TABS_BY_WORKTREE: AppState['browserTabsByWorktree'] = {}
const EMPTY_GROUPS_BY_WORKTREE: AppState['groupsByWorktree'] = {}
const EMPTY_LAYOUT_BY_WORKTREE: AppState['layoutByWorktree'] = {}
const EMPTY_ACTIVE_GROUP_ID_BY_WORKTREE: AppState['activeGroupIdByWorktree'] = {}

function pickBySurfaceIds<T>(
  source: Record<string, T>,
  surfaceIds: readonly string[],
  empty: Record<string, T>
): Record<string, T> {
  if (surfaceIds.length === 0) {
    return empty
  }
  const picked: Record<string, T> = {}
  for (const worktreeId of surfaceIds) {
    if (Object.hasOwn(source, worktreeId)) {
      picked[worktreeId] = source[worktreeId]
    }
  }
  return picked
}

export function useTerminalWorkspaceStoreBindings(controller: TerminalWorkspaceFoundation) {
  const { activeView, renderedActiveWorktreeId, workspaceSurfaceIds } = controller
  const activeTabId = useAppStore((state) => state.activeTabId)
  const activeTabIdByWorktree = useAppStore(
    useShallow((state) =>
      pickBySurfaceIds(
        state.activeTabIdByWorktree,
        workspaceSurfaceIds,
        EMPTY_ACTIVE_TAB_ID_BY_WORKTREE
      )
    )
  )
  const createTab = useAppStore((state) => state.createTab)
  const closeTab = useAppStore((state) => state.closeTab)
  const setActiveTab = useAppStore((state) => state.setActiveTab)
  const setActiveWorktree = useAppStore((state) => state.setActiveWorktree)
  const setTabCustomTitle = useAppStore((state) => state.setTabCustomTitle)
  const setTabColor = useAppStore((state) => state.setTabColor)
  const consumeSuppressedPtyExit = useAppStore((state) => state.consumeSuppressedPtyExit)
  const expandedPaneByTabId = useAppStore((state) => state.expandedPaneByTabId)
  const workspaceSessionReady = useAppStore((state) => state.workspaceSessionReady)
  const hydrationSucceeded = useAppStore((state) => state.hydrationSucceeded)
  const terminalStartupRestorationReady = useAppStore(
    (state) => state.terminalStartupRestorationReady
  )
  const startupWorktreeRefreshCompleted = useAppStore(
    (state) => state.startupWorktreeRefreshCompleted
  )
  const openFiles = useAppStore((state) => state.openFiles)
  const activeFileId = useAppStore((state) => state.activeFileId)
  const activeBrowserTabId = useAppStore((state) => state.activeBrowserTabId)
  const activeTabType = useAppStore((state) => state.activeTabType)
  const keybindings = useAppStore((state) => state.keybindings)
  const terminalShortcutPolicy = useAppStore(
    (state) => state.settings?.terminalShortcutPolicy ?? 'mio-first'
  )
  const mobileEmulatorEnabled = useAppStore(
    (state) => state.settings?.mobileEmulatorEnabled !== false
  )
  const setActiveTabType = useAppStore((state) => state.setActiveTabType)
  const setActiveFile = useAppStore((state) => state.setActiveFile)
  const closeFile = useAppStore((state) => state.closeFile)
  const makePreviewFilePermanent = useAppStore((state) => state.makePreviewFilePermanent)
  const pinFile = useAppStore((state) => state.pinFile)
  const browserTabsByWorktree = useAppStore(
    useShallow((state) =>
      pickBySurfaceIds(
        state.browserTabsByWorktree,
        workspaceSurfaceIds,
        EMPTY_BROWSER_TABS_BY_WORKTREE
      )
    )
  )
  const createBrowserTab = useAppStore((state) => state.createBrowserTab)
  const openNewBrowserTabInActiveWorkspace = useAppStore(
    (state) => state.openNewBrowserTabInActiveWorkspace
  )
  const openNewMarkdownInActiveWorkspace = useAppStore(
    (state) => state.openNewMarkdownInActiveWorkspace
  )
  const openNewTerminalTabInActiveWorkspace = useAppStore(
    (state) => state.openNewTerminalTabInActiveWorkspace
  )
  const closeBrowserTab = useAppStore((state) => state.closeBrowserTab)
  const setActiveBrowserTab = useAppStore((state) => state.setActiveBrowserTab)
  const groupsByWorktree = useAppStore(
    useShallow((state) =>
      pickBySurfaceIds(state.groupsByWorktree, workspaceSurfaceIds, EMPTY_GROUPS_BY_WORKTREE)
    )
  )
  const layoutByWorktree = useAppStore(
    useShallow((state) =>
      pickBySurfaceIds(state.layoutByWorktree, workspaceSurfaceIds, EMPTY_LAYOUT_BY_WORKTREE)
    )
  )
  const activeGroupIdByWorktree = useAppStore(
    useShallow((state) =>
      pickBySurfaceIds(
        state.activeGroupIdByWorktree,
        workspaceSurfaceIds,
        EMPTY_ACTIVE_GROUP_ID_BY_WORKTREE
      )
    )
  )
  const ensureWorktreeRootGroup = useAppStore((state) => state.ensureWorktreeRootGroup)
  const reconcileWorktreeTabModel = useAppStore((state) => state.reconcileWorktreeTabModel)
  const tabBarOrderByWorktree = useAppStore((state) => state.tabBarOrderByWorktree)
  const tabBarOrder = renderedActiveWorktreeId
    ? tabBarOrderByWorktree[renderedActiveWorktreeId]
    : undefined
  const activityTerminalPortals: ActivityTerminalPortalTarget[] = useActivityTerminalPortals(
    activeView === 'activity'
  )

  return {
    activeTabId,
    activeTabIdByWorktree,
    createTab,
    closeTab,
    setActiveTab,
    setActiveWorktree,
    setTabCustomTitle,
    setTabColor,
    consumeSuppressedPtyExit,
    expandedPaneByTabId,
    workspaceSessionReady,
    hydrationSucceeded,
    terminalStartupRestorationReady,
    startupWorktreeRefreshCompleted,
    openFiles,
    activeFileId,
    activeBrowserTabId,
    activeTabType,
    keybindings,
    terminalShortcutPolicy,
    mobileEmulatorEnabled,
    setActiveTabType,
    setActiveFile,
    closeFile,
    makePreviewFilePermanent,
    pinFile,
    browserTabsByWorktree,
    createBrowserTab,
    openNewBrowserTabInActiveWorkspace,
    openNewMarkdownInActiveWorkspace,
    openNewTerminalTabInActiveWorkspace,
    closeBrowserTab,
    setActiveBrowserTab,
    groupsByWorktree,
    layoutByWorktree,
    activeGroupIdByWorktree,
    ensureWorktreeRootGroup,
    reconcileWorktreeTabModel,
    tabBarOrderByWorktree,
    tabBarOrder,
    activityTerminalPortals
  }
}

export type TerminalWorkspaceStoreController = TerminalWorkspaceFoundation &
  ReturnType<typeof useTerminalWorkspaceStoreBindings>
