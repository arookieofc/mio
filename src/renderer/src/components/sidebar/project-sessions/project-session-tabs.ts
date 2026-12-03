import {
  buildActivityTabContext,
  buildActivityTabHostIndex,
  resolveActivityExecutionHostId
} from '@/components/activity/events/activity-event-builder-context'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { AllAgentPaneThreadsStoreData } from '@/components/activity/threads/use-agent-pane-thread-store-data'
import {
  findIndexedRepoOwnerForHost,
  resolveQualifiedIndexedRepoOwnerForHost
} from '@/lib/workspace/ownership/repo-owner-index'
import { getResolvedExecutionHostIdForWorktree } from '@/lib/workspace/ownership/resolved-worktree-execution-host'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { isExecutionHostAliasForWorktree } from '@/lib/workspace/ownership/worktree-execution-host-alias'
import type { StructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'

export function sessionTabKey(tabId: string): string {
  return `session-tab:${tabId}`
}

export function includeUnreportedSessionTabs(
  data: AllAgentPaneThreadsStoreData,
  threads: AgentPaneThread[],
  chatNames: StructuredChatTabNames
): AgentPaneThread[] {
  const representedTabs = new Set(threads.map((thread) => thread.tab.id))
  const representedPanes = new Set(threads.map((thread) => thread.paneKey))
  const chatTabs = new Map(data.structuredTabs.map((tab) => [tab.id, tab]))
  const contexts = buildActivityTabContext(data.tabsByWorktree, data.activityTabs, chatNames)
  const hosts = buildActivityTabHostIndex(data.activityTabs)
  const unreported: AgentPaneThread[] = []

  for (const [tabId, context] of contexts) {
    const chat = chatTabs.get(tabId)
    const { worktreeId, tab } = context
    if (representedTabs.has(tabId) || (!chat && !tab.launchAgent)) {
      continue
    }
    const paneKey = chat ? chatPaneKey(chat.entityId) : sessionTabKey(tabId)
    if (representedPanes.has(paneKey)) {
      continue
    }
    const hostId =
      resolveActivityExecutionHostId(context, undefined, tab.ptyId, hosts) ??
      getResolvedExecutionHostIdForWorktree(data, worktreeId)
    if (!hostId) {
      continue
    }
    const worktree = data.getKnownWorktreeById(worktreeId, hostId)
    if (!worktree || !isExecutionHostAliasForWorktree(hostId, worktree)) {
      continue
    }
    const repoHostId = worktree.runtimeOwnerEnvironmentId
      ? toRuntimeExecutionHostId(worktree.runtimeOwnerEnvironmentId)
      : hostId
    const repo =
      resolveQualifiedIndexedRepoOwnerForHost(data.repos, worktree.repoId, repoHostId).kind ===
      'resolved'
        ? findIndexedRepoOwnerForHost(data.repos, worktree.repoId, repoHostId)
        : null

    representedPanes.add(paneKey)
    unreported.push({
      paneKey,
      paneTitle: tab.customTitle || tab.generatedTitle || tab.title,
      worktree,
      repo,
      tab,
      agentType: chat?.agentSessionAgent ?? tab.launchAgent ?? 'unknown',
      currentAgentState: null,
      currentAgentEntry: null,
      responsePreview: '',
      latestTimestamp: tab.createdAt,
      latestEvent: null,
      events: [],
      isUnreportedSession: true,
      unread: false
    })
  }

  return unreported.length
    ? [...threads, ...unreported].sort((a, b) => b.latestTimestamp - a.latestTimestamp)
    : threads
}
