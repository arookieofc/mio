import { acceptedAgentStatuses } from '@/store/slices/agent-status/status-ownership/accepted-agent-statuses'
import type { AppState } from '@/store/types'

export type PaletteStatusInputsState = Pick<
  AppState,
  | 'agentStatusByPaneKey'
  | 'paneForegroundAgentByPaneKey'
  | 'runtimePaneTitlesByTabId'
  | 'ptyIdsByTabId'
  | 'terminalLayoutsByTabId'
  | 'tabsByWorktree'
  | 'unifiedTabsByWorktree'
  | 'browserTabsByWorktree'
  | 'browserPagesByWorkspace'
  | 'activeTabIdByWorktree'
  | 'activeGroupIdByWorktree'
  | 'groupsByWorktree'
  | 'lastVisitedAtByWorktreeId'
  | 'unreadTerminalTabs'
  | 'unreadAgentCompletionPanes'
>

/** The hottest maps, read as a snapshot rather than subscribed. See `selectPaletteIndexStatusSnapshot`. */
export type PaletteIndexStatusSnapshot = Pick<
  PaletteStatusInputsState,
  | 'agentStatusByPaneKey'
  | 'paneForegroundAgentByPaneKey'
  | 'runtimePaneTitlesByTabId'
  | 'unreadTerminalTabs'
  | 'unreadAgentCompletionPanes'
>

const EMPTY_PALETTE_INDEX_STATUS: PaletteIndexStatusSnapshot = Object.freeze({
  agentStatusByPaneKey: acceptedAgentStatuses(Object.entries({})),
  paneForegroundAgentByPaneKey: {},
  runtimePaneTitlesByTabId: {},
  unreadTerminalTabs: {},
  unreadAgentCompletionPanes: {}
})

/** Snapshot hot status/unread maps for index, filters and recent order together at open; PaletteLiveStatusProvider dots own live churn. */
export function selectPaletteIndexStatusSnapshot(
  s: Pick<
    AppState,
    | 'agentStatusByPaneKey'
    | 'paneForegroundAgentByPaneKey'
    | 'runtimePaneTitlesByTabId'
    | 'unreadTerminalTabs'
    | 'unreadAgentCompletionPanes'
  >,
  active: boolean
): PaletteIndexStatusSnapshot {
  if (!active) {
    return EMPTY_PALETTE_INDEX_STATUS
  }
  return {
    agentStatusByPaneKey: s.agentStatusByPaneKey,
    paneForegroundAgentByPaneKey: s.paneForegroundAgentByPaneKey,
    runtimePaneTitlesByTabId: s.runtimePaneTitlesByTabId,
    unreadTerminalTabs: s.unreadTerminalTabs,
    unreadAgentCompletionPanes: s.unreadAgentCompletionPanes
  }
}
