import { structuredChatWorkspaceHost } from '@/lib/workspace/ownership/structured-chat-workspace-host'
import type { AppState } from '@/store/types'
import {
  paneTitleForEntry,
  statusPreviewForEntry
} from '@/components/activity/threads/activity-thread-presentation'
import { selectVisibleAgentOrchestration } from '@/runtime/agent-orchestration/visible-agent-orchestration'
import { resolveStructuredChatTabName } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import { structuredAgentSessionOwnerForTab } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import type { SleepingAgentSessionRecord } from '../../../../../shared/agent-session/lifecycle/agent-session-resume'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import type {
  AgentStatusEntry,
  AgentType
} from '../../../../../shared/agent-status/contracts/agent-status-types'
import { getResolvedExecutionHostIdForWorktree } from '@/lib/workspace/ownership/resolved-worktree-execution-host'
import {
  getWorktreeExecutionHostId,
  LOCAL_EXECUTION_HOST_ID
} from '../../../../../shared/execution-host/execution-host'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import type { TerminalTab } from '../../../../../shared/workspace-layout/terminal-tab-types'
import { upsertRetainedProjectSession } from './retained-project-sessions-registry'
import {
  buildRetainedTerminalResume,
  resolveRetainedWorktreeAndRepo,
  settleStatusEntryForRetention
} from './retained-project-sessions-settlement'

/** Snapshot a closing native chat tab so the Projects sidebar keeps it restorable after tab close. */
export function retainClosedAgentSessionTab(
  state: AppState,
  tab: Tab,
  worktreeId: string,
  now: number = Date.now()
): void {
  const paneKey = chatPaneKey(tab.entityId)
  const tabOwnerHostId = structuredAgentSessionOwnerForTab(state, tab)
  const initialHostId =
    tabOwnerHostId ??
    getResolvedExecutionHostIdForWorktree(state, worktreeId) ??
    LOCAL_EXECUTION_HOST_ID
  const workspaceHostId = structuredChatWorkspaceHost(state.repos, worktreeId, initialHostId)
  const owner = resolveRetainedWorktreeAndRepo(state, worktreeId, workspaceHostId)
  if (!owner) {
    return
  }
  const executionHostId =
    tabOwnerHostId ??
    getWorktreeExecutionHostId(owner.worktree, owner.repo ?? undefined, initialHostId)
  const runtimeOrchestration = selectVisibleAgentOrchestration(state)
  const rawEntry = state.agentStatusByPaneKey.get(paneKey)
  const settledEntry = rawEntry
    ? settleStatusEntryForRetention(rawEntry, runtimeOrchestration)
    : undefined
  const savedName = resolveStructuredChatTabName(tab, state).savedName
  const agent: AgentType = settledEntry?.agentType ?? tab.agentSessionAgent ?? 'unknown'
  const terminalTab: TerminalTab = {
    id: tab.id,
    ptyId: null,
    worktreeId: tab.worktreeId,
    title: savedName ?? tab.generatedLabel ?? tab.label,
    customTitle: savedName,
    color: tab.color,
    isPinned: tab.isPinned,
    sortOrder: tab.sortOrder,
    createdAt: tab.createdAt,
    ...(tab.agentSessionAgent && isTuiAgent(tab.agentSessionAgent)
      ? { launchAgent: tab.agentSessionAgent }
      : {})
  }
  const generatedTitlesEnabled = state.settings?.tabAutoGenerateTitle === true
  const paneTitle = settledEntry
    ? paneTitleForEntry(settledEntry, terminalTab, generatedTitlesEnabled)
    : terminalTab.customTitle || terminalTab.title
  const responsePreview = settledEntry ? statusPreviewForEntry(settledEntry, 'done') : ''
  const latestTimestamp = settledEntry
    ? Math.max(settledEntry.updatedAt, tab.createdAt)
    : tab.createdAt
  const parentPaneKey =
    settledEntry?.orchestration?.parentPaneKey ?? runtimeOrchestration[paneKey]?.parentPaneKey

  upsertRetainedProjectSession({
    paneKey,
    ...(parentPaneKey ? { parentPaneKey } : {}),
    retainedAt: now,
    resume: {
      kind: 'structured-chat',
      worktreeId,
      sessionId: tab.entityId,
      agent,
      executionHostId
    },
    thread: {
      paneKey,
      paneTitle,
      worktree: owner.worktree,
      repo: owner.repo,
      tab: terminalTab,
      agentType: agent,
      currentAgentState: null,
      currentAgentEntry: null,
      ...(settledEntry ? { paneEntry: settledEntry } : {}),
      responsePreview,
      latestTimestamp,
      latestEvent: null,
      events: [],
      ...(settledEntry ? {} : { isUnreportedSession: true as const }),
      isRetainedClosedSession: true,
      unread: false
    }
  })
}

/** Snapshot agent panes owned by a closing terminal tab; plain shells are ignored. */
export function retainClosedTerminalAgentTab(
  state: AppState,
  closedTab: TerminalTab,
  worktreeId: string,
  now: number = Date.now()
): void {
  const statusMatches = new Map<string, AgentStatusEntry>()
  for (const [paneKey, entry] of state.agentStatusByPaneKey.entries()) {
    if (paneKey.startsWith(`${closedTab.id}:`) || entry.tabId === closedTab.id) {
      statusMatches.set(paneKey, entry)
    }
  }
  const sleepingMatches = new Map<string, SleepingAgentSessionRecord>()
  for (const [paneKey, record] of Object.entries(state.sleepingAgentSessionsByPaneKey)) {
    if (record && (paneKey.startsWith(`${closedTab.id}:`) || record.tabId === closedTab.id)) {
      sleepingMatches.set(paneKey, record)
    }
  }

  const candidatePaneKeys = new Set<string>([...statusMatches.keys(), ...sleepingMatches.keys()])
  if (candidatePaneKeys.size === 0) {
    if (!closedTab.launchAgent) {
      return
    }
    candidatePaneKeys.add(`session-tab:${closedTab.id}`)
  }

  const unifiedTab = (state.unifiedTabsByWorktree[worktreeId] ?? []).find(
    (entry) => entry.contentType === 'terminal' && entry.entityId === closedTab.id
  )
  const fallbackHostId =
    unifiedTab?.executionHostId ??
    getResolvedExecutionHostIdForWorktree(state, worktreeId) ??
    LOCAL_EXECUTION_HOST_ID
  const initialOwner = resolveRetainedWorktreeAndRepo(state, worktreeId, fallbackHostId)
  if (!initialOwner) {
    return
  }
  const executionHostId =
    unifiedTab?.executionHostId ??
    getWorktreeExecutionHostId(
      initialOwner.worktree,
      initialOwner.repo ?? undefined,
      fallbackHostId
    )
  const owner =
    executionHostId === fallbackHostId
      ? initialOwner
      : (resolveRetainedWorktreeAndRepo(state, worktreeId, executionHostId) ?? initialOwner)

  const runtimeOrchestration = selectVisibleAgentOrchestration(state)
  const generatedTitlesEnabled = state.settings?.tabAutoGenerateTitle === true

  for (const paneKey of candidatePaneKeys) {
    const rawEntry = statusMatches.get(paneKey)
    const sleeping = sleepingMatches.get(paneKey)
    const settledEntry = rawEntry
      ? settleStatusEntryForRetention(rawEntry, runtimeOrchestration)
      : undefined
    const providerSession = settledEntry?.providerSession ?? sleeping?.providerSession
    const agentType: AgentType =
      settledEntry?.agentType ?? sleeping?.agent ?? closedTab.launchAgent ?? 'unknown'
    if (
      agentType === 'unknown' &&
      !providerSession?.id &&
      !settledEntry &&
      !closedTab.launchAgent
    ) {
      continue
    }
    const cwd = providerSession?.cwd ?? closedTab.startupCwd
    const paneTitle = settledEntry
      ? paneTitleForEntry(settledEntry, closedTab, generatedTitlesEnabled)
      : sleeping?.prompt.trim() ||
        sleeping?.terminalTitle?.trim() ||
        closedTab.customTitle ||
        closedTab.generatedTitle ||
        closedTab.title
    const responsePreview = settledEntry ? statusPreviewForEntry(settledEntry, 'done') : ''
    const latestTimestamp = settledEntry?.updatedAt ?? sleeping?.updatedAt ?? closedTab.createdAt
    const parentPaneKey =
      settledEntry?.orchestration?.parentPaneKey ?? runtimeOrchestration[paneKey]?.parentPaneKey

    upsertRetainedProjectSession({
      paneKey,
      ...(parentPaneKey ? { parentPaneKey } : {}),
      retainedAt: now,
      resume: buildRetainedTerminalResume({
        worktreeId,
        agentType,
        providerSession,
        cwd,
        executionHostId,
        paneTitle
      }),
      thread: {
        paneKey,
        paneTitle,
        worktree: owner.worktree,
        repo: owner.repo,
        tab: closedTab,
        agentType,
        currentAgentState: null,
        currentAgentEntry: null,
        ...(settledEntry ? { paneEntry: settledEntry } : {}),
        responsePreview,
        latestTimestamp,
        latestEvent: null,
        events: [],
        ...(settledEntry ? {} : { isUnreportedSession: true as const }),
        isRetainedClosedSession: true,
        unread: false
      }
    })
  }
}

/** Find a closing terminal tab in legacy or unified tab buckets and retain its agent sessions. */
export function retainClosingTerminalTabById(
  state: AppState,
  tabId: string,
  now: number = Date.now()
): void {
  for (const [worktreeId, worktreeTabs] of Object.entries(state.tabsByWorktree)) {
    const match = worktreeTabs.find((entry) => entry.id === tabId)
    if (match) {
      retainClosedTerminalAgentTab(state, match, worktreeId, now)
      return
    }
  }
  for (const [worktreeId, unifiedTabs] of Object.entries(state.unifiedTabsByWorktree)) {
    const unified = unifiedTabs.find(
      (entry) => entry.contentType === 'terminal' && entry.entityId === tabId
    )
    if (unified) {
      retainClosedTerminalAgentTab(
        state,
        {
          id: tabId,
          ptyId: null,
          worktreeId,
          title: unified.customLabel ?? unified.generatedLabel ?? unified.label,
          generatedTitle: unified.generatedLabel,
          aiVaultTitle: unified.aiVaultTitle,
          quickCommandLabel: unified.quickCommandLabel,
          customTitle: unified.customLabel,
          color: unified.color,
          isPinned: unified.isPinned,
          sortOrder: unified.sortOrder,
          createdAt: unified.createdAt
        },
        worktreeId,
        now
      )
      return
    }
  }
}
