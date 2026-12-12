import { structuredChatWorkspaceHost } from '@/lib/workspace/ownership/structured-chat-workspace-host'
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
import type { RetainedProjectSession } from './retained-project-sessions-registry'

export function sessionTabKey(tabId: string): string {
  return `session-tab:${tabId}`
}

export function includeRetainedProjectSessions(
  data: Pick<AllAgentPaneThreadsStoreData, 'getKnownWorktreeById'> &
    Partial<Pick<AllAgentPaneThreadsStoreData, 'repos'>>,
  threads: AgentPaneThread[],
  retainedSessions: readonly RetainedProjectSession[]
): AgentPaneThread[] {
  if (retainedSessions.length === 0) {
    return threads
  }
  const livePaneKeys = new Set(threads.map((thread) => thread.paneKey))
  const liveProviderSessions = new Set<string>()
  for (const thread of threads) {
    const providerId =
      thread.currentAgentEntry?.providerSession?.id ?? thread.paneEntry?.providerSession?.id
    if (providerId) {
      liveProviderSessions.add(`${thread.worktree.id}\0${providerId}`)
    }
  }
  const surviving: AgentPaneThread[] = []
  for (const record of retainedSessions) {
    if (livePaneKeys.has(record.paneKey)) {
      continue
    }
    const retainedProviderId =
      record.resume.kind === 'cli-terminal' ? record.resume.providerSession.id : undefined
    if (
      retainedProviderId &&
      liveProviderSessions.has(`${record.resume.worktreeId}\0${retainedProviderId}`)
    ) {
      continue
    }
    const workspaceHostId =
      record.resume.kind === 'structured-chat'
        ? structuredChatWorkspaceHost(
            data.repos,
            record.resume.worktreeId,
            record.resume.executionHostId
          )
        : record.resume.executionHostId
    const worktree =
      data.getKnownWorktreeById(record.resume.worktreeId, workspaceHostId) ??
      data.getKnownWorktreeById(record.resume.worktreeId)
    if (!worktree) {
      continue
    }
    const repoHostId = worktree.runtimeOwnerEnvironmentId
      ? toRuntimeExecutionHostId(worktree.runtimeOwnerEnvironmentId)
      : workspaceHostId
    const repo =
      data.repos &&
      resolveQualifiedIndexedRepoOwnerForHost(data.repos, worktree.repoId, repoHostId).kind ===
        'resolved'
        ? findIndexedRepoOwnerForHost(data.repos, worktree.repoId, repoHostId)
        : record.thread.repo
    livePaneKeys.add(record.paneKey)
    surviving.push(
      record.thread.worktree === worktree && record.thread.repo === repo
        ? record.thread
        : { ...record.thread, worktree, repo }
    )
  }
  return surviving.length > 0
    ? [...threads, ...surviving].sort((a, b) => b.latestTimestamp - a.latestTimestamp)
    : threads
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
    const tabHostId =
      resolveActivityExecutionHostId(context, undefined, tab.ptyId, hosts) ??
      getResolvedExecutionHostIdForWorktree(data, worktreeId)
    if (!tabHostId) {
      continue
    }
    const hostId = chat ? structuredChatWorkspaceHost(data.repos, worktreeId, tabHostId) : tabHostId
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
