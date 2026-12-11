import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { AllAgentPaneThreadsStoreData } from '@/components/activity/threads/use-agent-pane-thread-store-data'
import { isExecutionHostAliasForWorktree } from '@/lib/workspace/ownership/worktree-execution-host-alias'
import {
  findIndexedRepoOwnerForHost,
  resolveQualifiedIndexedRepoOwnerForHost
} from '@/lib/workspace/ownership/repo-owner-index'
import { readWebChatMark } from '@/store/slices/agent-status/structured-sessions/chat-read-mark-aliases'
import { defaultAgentChatLabel } from '../../../../../shared/agent-session/conversation-naming/agent-session-chat-label'
import {
  chatPaneKey,
  structuredAgentSessionTabId
} from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { getLocalProxyRuntimeEnvironmentId } from '../../../../../shared/execution-host/local-proxy-runtime-environment'
import type { HostedProjectChatHistoryEntry } from './use-project-chat-history'

export function includeProjectChatHistory(
  data: Pick<
    AllAgentPaneThreadsStoreData,
    'getKnownWorktreeById' | 'repos' | 'activityClearedAtByPaneKey' | 'structuredTabs'
  >,
  threads: AgentPaneThread[],
  history: readonly HostedProjectChatHistoryEntry[]
): AgentPaneThread[] {
  if (history.length === 0) {
    return threads
  }
  const shown = new Set(threads.map((thread) => thread.paneKey))
  for (const tab of data.structuredTabs) {
    shown.add(chatPaneKey(tab.entityId))
  }
  const proxyId = getLocalProxyRuntimeEnvironmentId()
  const saved: AgentPaneThread[] = []
  for (const entry of history) {
    const paneKey = chatPaneKey(entry.sessionId)
    const clearedAt = readWebChatMark(data, 'activityClearedAtByPaneKey', paneKey)
    if (shown.has(paneKey) || (clearedAt !== undefined && clearedAt >= entry.lastActivityAt)) {
      continue
    }
    const worktree =
      data.getKnownWorktreeById(entry.workspaceId, entry.hostId) ??
      (entry.hostId === LOCAL_EXECUTION_HOST_ID && proxyId
        ? data.getKnownWorktreeById(entry.workspaceId, toRuntimeExecutionHostId(proxyId))
        : undefined)
    if (!worktree || !isExecutionHostAliasForWorktree(entry.hostId, worktree)) {
      continue
    }
    const repoHostId = worktree.runtimeOwnerEnvironmentId
      ? toRuntimeExecutionHostId(worktree.runtimeOwnerEnvironmentId)
      : entry.hostId
    const repo =
      resolveQualifiedIndexedRepoOwnerForHost(data.repos, worktree.repoId, repoHostId).kind ===
      'resolved'
        ? findIndexedRepoOwnerForHost(data.repos, worktree.repoId, repoHostId)
        : null
    const title = entry.title ?? defaultAgentChatLabel(entry.agent)
    shown.add(paneKey)
    saved.push({
      paneKey,
      paneTitle: title,
      worktree,
      repo,
      tab: {
        id: structuredAgentSessionTabId(entry.sessionId),
        ptyId: null,
        worktreeId: worktree.id,
        title,
        customTitle: entry.title,
        color: null,
        isPinned: false,
        sortOrder: 0,
        createdAt: entry.createdAt
      },
      agentType: entry.agent,
      currentAgentState: null,
      currentAgentEntry: null,
      responsePreview: '',
      latestTimestamp: entry.lastActivityAt,
      latestEvent: null,
      events: [],
      isRetainedClosedSession: true,
      savedProjectChat: { sessionId: entry.sessionId, hostId: entry.hostId },
      unread: false
    })
  }
  return saved.length > 0
    ? [...threads, ...saved].sort((a, b) => b.latestTimestamp - a.latestTimestamp)
    : threads
}
