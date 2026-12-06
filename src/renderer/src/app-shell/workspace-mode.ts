import type {
  ActiveRightSidebarTab,
  ActivityBarPosition,
  ActivityBarSide,
  ActivityBarSideById
} from '../../../shared/ui-chrome/ui-chrome-types'

export type WorkspaceMode = 'work' | 'code'

type WorkspaceModeSettings = {
  workspaceMode?: WorkspaceMode
  toolsSidebarPosition?: 'left' | 'right'
}

/** Work is the default: older profiles without the preference keep it. */
export function resolveWorkspaceMode(
  settings: WorkspaceModeSettings | null | undefined
): WorkspaceMode {
  return settings?.workspaceMode === 'code' ? 'code' : 'work'
}

export function selectWorkspaceSidebarSide(state: {
  settings: WorkspaceModeSettings | null | undefined
}): 'left' | 'right' {
  return workspaceModeLayoutBundle(resolveWorkspaceMode(state.settings)).toolsSidebarPosition ===
    'left'
    ? 'right'
    : 'left'
}

export function selectToolsPanelSide(state: {
  settings: WorkspaceModeSettings | null | undefined
  activityBarPosition: ActivityBarPosition
  activityBarSideById: ActivityBarSideById
  rightSidebarEffectiveTab: ActiveRightSidebarTab | null
  rightSidebarTab: ActiveRightSidebarTab
}): ActivityBarSide {
  const home = workspaceModeLayoutBundle(resolveWorkspaceMode(state.settings)).toolsSidebarPosition
  return state.activityBarPosition === 'side'
    ? (state.activityBarSideById[state.rightSidebarEffectiveTab ?? state.rightSidebarTab] ?? home)
    : home
}

export function selectLeftTitlebarInset(state: {
  settings: WorkspaceModeSettings | null | undefined
  sidebarOpen: boolean
}): boolean {
  return selectWorkspaceSidebarSide(state) === 'right' || !state.sidebarOpen
}

export function selectRightWorkspaceColumnOpen(
  state: Parameters<typeof selectToolsPanelSide>[0] & {
    sidebarOpen: boolean
    rightSidebarOpen: boolean
  }
): boolean {
  return (
    (state.sidebarOpen && selectWorkspaceSidebarSide(state) === 'right') ||
    (state.rightSidebarOpen && selectToolsPanelSide(state) === 'right')
  )
}

export type WorkspaceModeLayoutBundle = {
  toolsSidebarPosition: 'left' | 'right'
  /** Left session sidebar open. */
  sidebarOpen: boolean
  /** Tools sidebar open. */
  rightSidebarOpen: boolean
  rightSidebarTab: ActiveRightSidebarTab
}

/** Fixed panel arrangement each mode switch restores. */
export function workspaceModeLayoutBundle(mode: WorkspaceMode): WorkspaceModeLayoutBundle {
  // Why: Work pairs the session list with a center chat; Code pairs the file
  // tree with editor center and chat right. Both stay pinned, not dragged.
  return mode === 'code'
    ? {
        toolsSidebarPosition: 'left',
        sidebarOpen: false,
        rightSidebarOpen: true,
        rightSidebarTab: 'explorer'
      }
    : {
        toolsSidebarPosition: 'right',
        sidebarOpen: true,
        rightSidebarOpen: false,
        rightSidebarTab: 'explorer'
      }
}
