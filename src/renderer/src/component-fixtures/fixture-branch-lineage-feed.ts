// Fixtures' stand-in for a host's naming notes, including real fork parent links.
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import type { AgentSessionConversationName } from '../../../shared/agent-session/agent-session-wire'
import type { RuntimeClientTarget } from '../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type FixtureBranchChat = {
  sessionId: string
  name: string | null
  forkedFrom?: string | null
}

export function stubBranchLineageFeed(
  target: RuntimeClientTarget,
  chats: readonly FixtureBranchChat[]
): void {
  const names = new Map<string, AgentSessionConversationName>(
    chats.map((chat) => [
      chat.sessionId,
      {
        sessionId: chat.sessionId,
        conversationName: chat.name,
        forkedFrom:
          chat.forkedFrom === undefined
            ? undefined
            : chat.forkedFrom === null
              ? null
              : { sessionId: chat.forkedFrom }
      }
    ])
  )
  const feed = getStructuredAgentSessionStatusFeed(target)
  Object.assign(feed, {
    activate: () => () => {},
    getNamingSnapshot: () => names,
    getAssociationRevision: () => 1,
    subscribeSession: () => () => {}
  })
}
