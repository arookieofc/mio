import type { AgentSessionConversationView } from '../../../../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import type { ProjectChatHistoryEntry } from '../../../../../../shared/agent-session/view/project-chat-history'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../../shared/execution-host/execution-host'
import {
  clearedInto,
  conversationRecordReader,
  createCanonicalSessionPaneResolver
} from '../../../../orchestration/addressing/session-lineage/structured-session-lineage'
import { readSessionWorkerParentLineage } from '../../../../orchestration/crew/session-worker-parent-lineage'
import { chatPaneKeySessionId } from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import { defineMethod } from '../../../core'
import { requireInstalledStructuredHost } from '../creation/structured-agent-session-gate'
import { clientOpensStructuredChatFromHistory } from '../structured-agent-session-policy'

const PROJECT_CHAT_HISTORY_LIMIT = 200

export function listProjectChatHistory(
  records: readonly AgentSessionConversationView[],
  openSessionIds: ReadonlySet<string>,
  canOpen: (record: AgentSessionConversationView) => boolean,
  parentPaneKeyBySession?: ReadonlyMap<string, string>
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
      lastActivityAt: record.lastTurn?.at ?? record.updatedAt,
      ...(parentPaneKeyBySession?.get(record.sessionId)
        ? { parentPaneKey: parentPaneKeyBySession.get(record.sessionId) }
        : {})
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
    // Why durable lineage: worker rows restored from history outlive the presentation recency window
    // the runtime orchestration projection keeps, so their parent pane must come from the Dispatch log.
    const db = ctx.runtime.getExistingOrchestrationDb()
    const parentPaneKeyBySession = new Map<string, string>()
    if (db) {
      const resolve = createCanonicalSessionPaneResolver(conversationRecordReader(store))
      const lineage = readSessionWorkerParentLineage(
        db,
        store.listConversations().map((record) => record.sessionId)
      )
      for (const [session, parentSession] of lineage) {
        // Why canonical keys on both ends: the Dispatch log names lineage roots, history lists successors.
        const sessionPaneKey = resolve(session)
        const parentPaneKey = resolve(parentSession)
        if (parentPaneKey !== sessionPaneKey) {
          const canonicalSession = chatPaneKeySessionId(sessionPaneKey) ?? session
          parentPaneKeyBySession.set(canonicalSession, parentPaneKey)
        }
      }
    }
    return listProjectChatHistory(
      store.listConversations(),
      openSessionIds,
      (record) =>
        !isBotHome?.(record.location.workspaceId) &&
        clientOpensStructuredChatFromHistory(ctx, record.provider),
      parentPaneKeyBySession
    )
  }
})
