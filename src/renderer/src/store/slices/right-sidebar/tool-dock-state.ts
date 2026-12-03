import { resolveWorkspaceMode } from '@/app-shell/workspace-mode'
import type { AppState } from '../../types'

type DockState = Pick<AppState, 'sidebarOpen' | 'rightSidebarOpen'> & {
  settings: Pick<NonNullable<AppState['settings']>, 'workspaceMode'> | null
}

export function toolPanelVisibility(state: DockState, open: boolean) {
  return {
    rightSidebarOpen: open,
    ...(open && resolveWorkspaceMode(state.settings) === 'code' && { sidebarOpen: false })
  }
}

export function workspaceListVisibility(state: DockState, open: boolean) {
  return {
    sidebarOpen: open,
    ...(open && resolveWorkspaceMode(state.settings) === 'code' && { rightSidebarOpen: false })
  }
}

export function listOwnsDock(state: DockState) {
  return (
    state.sidebarOpen &&
    !(resolveWorkspaceMode(state.settings) === 'code' && state.rightSidebarOpen)
  )
}
