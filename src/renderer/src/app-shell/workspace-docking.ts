import type {
  ActiveRightSidebarTab,
  ActivityBarPosition,
  ActivityBarSide,
  ActivityBarSideById
} from '../../../shared/ui-chrome/ui-chrome-types'

export const WORKSPACE_SIDEBAR_SIDE = 'right'
export const DEFAULT_TOOLS_PANEL_SIDE = 'left'

export function selectToolsPanelSide(state: {
  activityBarPosition: ActivityBarPosition
  activityBarSideById: ActivityBarSideById
  rightSidebarEffectiveTab: ActiveRightSidebarTab | null
  rightSidebarTab: ActiveRightSidebarTab
}): ActivityBarSide {
  const activeTab = state.rightSidebarEffectiveTab ?? state.rightSidebarTab
  return state.activityBarPosition === 'side'
    ? (state.activityBarSideById[activeTab] ?? DEFAULT_TOOLS_PANEL_SIDE)
    : DEFAULT_TOOLS_PANEL_SIDE
}

export function selectRightWorkspaceColumnOpen(
  state: Parameters<typeof selectToolsPanelSide>[0] & {
    sidebarOpen: boolean
    rightSidebarOpen: boolean
  }
): boolean {
  return state.sidebarOpen || (state.rightSidebarOpen && selectToolsPanelSide(state) === 'right')
}
