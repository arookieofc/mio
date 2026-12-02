import type { AppState } from '../../types'

type DockState = Pick<AppState, 'sidebarOpen' | 'rightSidebarOpen'> & {
  settings: Pick<NonNullable<AppState['settings']>, 'toolsSidebarPosition'> | null
}

export function toolPanelVisibility(state: DockState, open: boolean) {
  return {
    rightSidebarOpen: open,
    ...(open && state.settings?.toolsSidebarPosition === 'left' && { sidebarOpen: false })
  }
}

export function workspaceListVisibility(state: DockState, open: boolean) {
  return {
    sidebarOpen: open,
    ...(open && state.settings?.toolsSidebarPosition === 'left' && { rightSidebarOpen: false })
  }
}

export function listOwnsDock(state: DockState) {
  return (
    state.sidebarOpen &&
    !(state.settings?.toolsSidebarPosition === 'left' && state.rightSidebarOpen)
  )
}
