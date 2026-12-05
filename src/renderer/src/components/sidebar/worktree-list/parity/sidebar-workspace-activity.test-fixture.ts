import type { AppState } from '@/store/types'
import { getLiveAgentStatusByWorktreeId } from '@/lib/workspace/activity/worktree-activity-state'
import { tabHasLivePty } from '../../../../../../shared/workspace-layout/terminal-surfaces/tab-has-live-pty'
import { getWorktreeIdsWithStructuredChat } from '@/components/sidebar/worktree-list/listing/visible-worktree-activity-inputs'
import {
  isIdleWorkspaceActivity,
  type WorkspaceActivityFacts
} from '../../../../../../shared/sidebar-list/feed-facts/workspace-activity-facts'

/** The window's own activity facts, from the same store slices the sidebar filter reads. */
export function readWindowWorkspaceActivityFacts(
  state: Pick<
    AppState,
    | 'tabsByWorktree'
    | 'ptyIdsByTabId'
    | 'browserTabsByWorktree'
    | 'unifiedTabsByWorktree'
    | 'agentStatusByPaneKey'
  > &
    Partial<Pick<AppState, 'structuredChatSleptAtByPaneKey'>>,
  now: number
): Map<string, WorkspaceActivityFacts> {
  const structuredChatIds = getWorktreeIdsWithStructuredChat(
    state.unifiedTabsByWorktree,
    state.structuredChatSleptAtByPaneKey
  )
  const agentById = getLiveAgentStatusByWorktreeId(
    state.agentStatusByPaneKey,
    state.tabsByWorktree,
    now
  )
  const ids = new Set([
    ...Object.keys(state.tabsByWorktree),
    ...Object.keys(state.browserTabsByWorktree),
    ...structuredChatIds,
    ...agentById.keys()
  ])
  const facts = new Map<string, WorkspaceActivityFacts>()
  for (const id of ids) {
    const fact: WorkspaceActivityFacts = {
      terminal: (state.tabsByWorktree[id] ?? []).some((tab) =>
        tabHasLivePty(state.ptyIdsByTabId, tab.id)
      )
        ? 'live'
        : null,
      browser: (state.browserTabsByWorktree[id]?.length ?? 0) > 0,
      structuredChat: structuredChatIds.has(id),
      agent: agentById.get(id) ?? null
    }
    if (!isIdleWorkspaceActivity(fact)) {
      facts.set(id, fact)
    }
  }
  return facts
}
