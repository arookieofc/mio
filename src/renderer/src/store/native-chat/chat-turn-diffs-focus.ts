import { recomputeOn } from '@/lib/recompute-on'
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { isStructuredTab } from '../../../../shared/agent-session/view/structured-agent-session-tab'
import type { NativeChatDiffTarget } from '../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { Tab, TabGroup } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import {
  dispatchChatDiffReveal,
  findFallbackChatTurnDiffTabIdForWorktree,
  getChatTurnDiffWorktreeVersion,
  getLastFocusedChatTabId,
  hasChatTurnDiffRecord,
  rememberFocusedChatTab,
  subscribeChatTurnDiffWorktree,
  useChatTurnDiffRecord,
  type ChatTurnDiffSessionRecord
} from './chat-turn-diffs-store'

const EMPTY_TABS: readonly Tab[] = []
const EMPTY_GROUPS: readonly TabGroup[] = []

function isChatCandidateTab(tab: Tab): boolean {
  if (isStructuredTab(tab)) {
    return true
  }
  return (
    tab.contentType === 'terminal' &&
    (tab.viewMode === 'chat' ||
      hasChatTurnDiffRecord(tab.id) ||
      (tab.entityId !== tab.id && hasChatTurnDiffRecord(tab.entityId)))
  )
}

function resolveChatTabDiffKey(tab: Tab): string {
  if (isStructuredTab(tab)) {
    return tab.id
  }
  if (hasChatTurnDiffRecord(tab.id)) {
    return tab.id
  }
  if (tab.entityId && hasChatTurnDiffRecord(tab.entityId)) {
    return tab.entityId
  }
  return tab.id
}

function resolveChatTabTitle(tab: Tab): string | null {
  return (
    tab.customLabel?.trim() ||
    tab.aiVaultTitle?.title?.trim() ||
    tab.generatedLabel?.trim() ||
    tab.label?.trim() ||
    null
  )
}

function findMatchingTab(tabs: readonly Tab[], targetTabId: string): Tab | null {
  return (
    tabs.find(
      (tab) =>
        tab.id === targetTabId || (tab.contentType === 'terminal' && tab.entityId === targetTabId)
    ) ?? null
  )
}

export function findChatDiffTabTitle(tabs: readonly Tab[], tabId: string): string | null {
  const tab = findMatchingTab(tabs, tabId)
  return tab ? resolveChatTabTitle(tab) : null
}

function pickBestChatTab(
  tabs: readonly Tab[],
  groups: readonly TabGroup[],
  activeGroupId: string | undefined,
  lastFocusedTabId: string | null
): { tab: Tab | null; fromFocused: boolean } {
  const focusedGroupId = activeGroupId ?? groups[0]?.id
  const focusedActiveTabId = groups.find((group) => group.id === focusedGroupId)?.activeTabId
  const focusedTab = focusedActiveTabId
    ? (tabs.find((tab) => tab.id === focusedActiveTabId) ?? null)
    : null
  if (focusedTab && isChatCandidateTab(focusedTab)) {
    return { tab: focusedTab, fromFocused: true }
  }

  if (lastFocusedTabId) {
    const remembered = findMatchingTab(tabs, lastFocusedTabId)
    if (remembered && isChatCandidateTab(remembered)) {
      return { tab: remembered, fromFocused: false }
    }
  }

  const activeInOtherGroupIds = new Set(
    groups
      .map((group) => group.activeTabId)
      .filter((id): id is string => id !== null && id !== focusedActiveTabId)
  )
  const candidates = tabs.filter(isChatCandidateTab)
  if (candidates.length === 0) {
    return { tab: null, fromFocused: false }
  }
  const sorted = [...candidates].sort((left, right) => {
    const leftHasDiffs = hasChatTurnDiffRecord(resolveChatTabDiffKey(left)) ? 1 : 0
    const rightHasDiffs = hasChatTurnDiffRecord(resolveChatTabDiffKey(right)) ? 1 : 0
    if (leftHasDiffs !== rightHasDiffs) {
      return rightHasDiffs - leftHasDiffs
    }
    const leftVisible = activeInOtherGroupIds.has(left.id) ? 1 : 0
    const rightVisible = activeInOtherGroupIds.has(right.id) ? 1 : 0
    if (leftVisible !== rightVisible) {
      return rightVisible - leftVisible
    }
    return (right.lastFocusedAt ?? right.createdAt) - (left.lastFocusedAt ?? left.createdAt)
  })
  return { tab: sorted[0] ?? null, fromFocused: false }
}

export type FocusedChatTurnDiffs = {
  tabId: string | null
  chatTitle: string | null
  record: ChatTurnDiffSessionRecord | null
  hasChatTab: boolean
}

/** Resolve the focused or remembered chat tab for a worktree without creating store churn. */
export function useFocusedChatTurnDiffs(
  worktreeId: string | null,
  enabled: boolean
): FocusedChatTurnDiffs {
  const { tabs, groups, activeGroupId } = useAppStore(
    useShallow((state) => ({
      tabs:
        enabled && worktreeId
          ? (state.unifiedTabsByWorktree[worktreeId] ?? EMPTY_TABS)
          : EMPTY_TABS,
      groups:
        enabled && worktreeId ? (state.groupsByWorktree[worktreeId] ?? EMPTY_GROUPS) : EMPTY_GROUPS,
      activeGroupId: enabled && worktreeId ? state.activeGroupIdByWorktree[worktreeId] : undefined
    }))
  )

  const subscribeWorktree = useCallback(
    (listener: () => void) => subscribeChatTurnDiffWorktree(enabled ? worktreeId : null, listener),
    [enabled, worktreeId]
  )
  const worktreeDiffVersion = useSyncExternalStore(subscribeWorktree, () =>
    enabled ? getChatTurnDiffWorktreeVersion(worktreeId) : 0
  )

  const { targetTab, targetTabId, fromFocused } = useMemo(
    () =>
      recomputeOn([worktreeDiffVersion], () => {
        if (!enabled || !worktreeId) {
          return { targetTab: null, targetTabId: null, fromFocused: false }
        }
        const lastFocusedId = getLastFocusedChatTabId(worktreeId)
        const picked = pickBestChatTab(tabs, groups, activeGroupId, lastFocusedId)
        if (picked.tab) {
          return {
            targetTab: picked.tab,
            targetTabId: resolveChatTabDiffKey(picked.tab),
            fromFocused: picked.fromFocused
          }
        }
        const fallbackId =
          lastFocusedId && hasChatTurnDiffRecord(lastFocusedId)
            ? lastFocusedId
            : findFallbackChatTurnDiffTabIdForWorktree(worktreeId)
        return { targetTab: null, targetTabId: fallbackId, fromFocused: false }
      }),
    [activeGroupId, enabled, groups, tabs, worktreeDiffVersion, worktreeId]
  )

  useEffect(() => {
    if (enabled && worktreeId && fromFocused && targetTabId) {
      rememberFocusedChatTab(worktreeId, targetTabId)
    }
  }, [enabled, fromFocused, targetTabId, worktreeId])

  const record = useChatTurnDiffRecord(enabled ? targetTabId : null)
  const chatTitle = targetTab ? resolveChatTabTitle(targetTab) : null

  return useMemo(
    () => ({
      tabId: targetTabId,
      chatTitle,
      record,
      hasChatTab: targetTab !== null || record !== null
    }),
    [chatTitle, record, targetTab, targetTabId]
  )
}

export function requestChatDiffReveal(
  tabId: string,
  target: NativeChatDiffTarget,
  turnKey?: string
): void {
  const state = useAppStore.getState()
  for (const [worktreeId, tabs] of Object.entries(state.unifiedTabsByWorktree)) {
    const found = findMatchingTab(tabs, tabId)
    if (found) {
      state.activateTab(found.id, { worktreeId })
      break
    }
  }
  dispatchChatDiffReveal(tabId, target, turnKey)
}
