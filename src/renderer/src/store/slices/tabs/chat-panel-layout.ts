import type { TabsSlice, TabSplitTarget } from './tabs-slice-contract'
import { insertSplitGroup } from './tabs-group-actions'
import { sanitizeRecentTabIds } from './tab-selection-history'
import { separateChatPanelGroups } from '../../../../../shared/workspace-layout/tab-groups/chat-panel-separation'
import { collectTabGroupLayoutGroupIds } from '../../../../../shared/workspace-layout/tab-groups/tab-group-moves'

type ChatPanelLayout = Pick<
  TabsSlice,
  'unifiedTabsByWorktree' | 'groupsByWorktree' | 'activeGroupIdByWorktree' | 'layoutByWorktree'
>

/** Separate chats into the fixed panel; the pure step lives in shared so the writer ratchet stays flat. */
export function applyDefaultChatPanelLayout(
  state: ChatPanelLayout,
  worktreeId: string
): ChatPanelLayout {
  return separateChatPanelGroups(state, worktreeId, {
    splitGroup: insertSplitGroup,
    sanitizeRecentTabIds
  })
}

export type ChatPanelCreateRouting = {
  splitTarget: TabSplitTarget | undefined
  contentGroupId: string | undefined
  chatGroupId: string | undefined
}

/** Route a new tab beside the fixed panel instead of mixing it; no-op without one. */
export function resolveChatPanelCreateRouting(
  state: ChatPanelLayout,
  worktreeId: string,
  contentType: string,
  init?: { targetGroupId?: string; split?: TabSplitTarget; activate?: boolean }
): ChatPanelCreateRouting {
  const routing: ChatPanelCreateRouting = {
    splitTarget: undefined,
    contentGroupId: undefined,
    chatGroupId: undefined
  }
  const chatGroup = (state.groupsByWorktree[worktreeId] ?? []).find((group) => group.isChatPanel)
  if (!chatGroup || init?.split) {
    return routing
  }
  if (contentType === 'agent-session') {
    routing.chatGroupId = init?.targetGroupId ?? chatGroup.id
    return routing
  }
  const layoutGroupIds = collectTabGroupLayoutGroupIds(state.layoutByWorktree[worktreeId])
  routing.contentGroupId = (state.groupsByWorktree[worktreeId] ?? []).find(
    (group) => !group.isChatPanel && layoutGroupIds.has(group.id)
  )?.id
  if (!routing.contentGroupId) {
    routing.splitTarget = {
      sourceGroupId: init?.targetGroupId ?? chatGroup.id,
      splitDirection: 'left',
      activate: init?.activate ?? true
    }
  }
  return routing
}

/**
 * The chat column is no longer pinned: closing or dragging out its last chat
 * collapses the split like any other pane.
 */
export function shouldPinChatPanelColumn(): boolean {
  return false
}
