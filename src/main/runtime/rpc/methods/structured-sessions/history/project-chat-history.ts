import type { AgentSessionConversationView } from '../../../../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import type { ProjectChatHistoryEntry } from '../../../../../../shared/agent-session/view/project-chat-history'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import { clearedInto } from '../../../../orchestration/addressing/session-lineage/structured-session-lineage'
import { defineMethod } from '../../../core'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'
import { clientOpensStructuredChatFromHistory } from '../structured-agent-session-policy'

const PROJECT_CHAT_HISTORY_LIMIT = 200

export function listProjectChatHistory(
  records: readonly AgentSessionConversationView[],
  openSessionIds: ReadonlySet<string>,
  canOpen: (record: AgentSessionConversationView) => boolean
): ProjectChatHistoryEntry[] {
  const entries: ProjectChatHistoryEntry[] = []
  for (const record of records) {
    const title = record.conversationName || record.lastTurn?.prompt || null
    if (
      record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID ||
      openSessionIds.has(record.sessionId) ||
      clearedInto(record) ||
      (!title && !record.lastTurn) ||
      !canOpen(record)
    ) {
      continue
    }
    entries.push({
      sessionId: record.sessionId,
      workspaceId: record.location.workspaceId,
      agent: record.provider,
      title,
      createdAt: record.createdAt,
      lastActivityAt: record.lastTurn?.at ?? record.updatedAt
    })
  }
  return entries
    .sort((a, b) => b.lastActivityAt - a.lastActivityAt)
    .slice(0, PROJECT_CHAT_HISTORY_LIMIT)
}

export const PROJECT_CHAT_HISTORY_METHOD = defineMethod({
  name: 'agentSession.projectChatHistory',
  permission: 'workspace',
  params: null,
  handler: async (_params, ctx): Promise<ProjectChatHistoryEntry[]> => {
    const {
      deps: { store, isBotHome }
    } = await requireInstalledStructuredHost(ctx)
    const openSessionIds = new Set([
      ...store.listVisibleSessionIds(),
      ...store.listBackgroundSessionIds()
    ])
    return listProjectChatHistory(
      store.listConversations(),
      openSessionIds,
      (record) =>
        !isBotHome?.(record.location.workspaceId) &&
        clientOpensStructuredChatFromHistory(ctx, record.provider)
    )
  }
})
