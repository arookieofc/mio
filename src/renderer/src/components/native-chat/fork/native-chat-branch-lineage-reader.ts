import { structuredChatShownName } from '@/runtime/native-chat/naming/structured-chat-shown-name'
import { structuredAgentSessionTargetForTab } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { structuredAgentSessionStatusFeedKey } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { AgentSessionConversationNames } from '../../../../../shared/agent-session/conversation-naming/agent-session-conversation-names'
import type { AgentSessionStatusSnapshot } from '../../../../../shared/agent-session/view/agent-session-status-snapshot-fold'
import type { AppState } from '@/store/types'
import {
  structuredChatTabBySessionId,
  structuredChatWorkspacesBySessionId
} from '@/lib/agent-session/tab-identity/structured-chat-tab-index'
import {
  nativeChatBranchLineage,
  type NativeChatBranchNodeInput
} from './native-chat-branch-lineage-model'

type NamingFeed = {
  getNamingSnapshot: () => AgentSessionConversationNames
  getSnapshot: () => AgentSessionStatusSnapshot
}

/** The host of an open chat, as a primitive a store selector can compare; null when none owns it. */
export function nativeChatSessionBranchTargetKey(
  state: AppState,
  sessionId: string
): string | null {
  for (const workspaceId of structuredChatWorkspacesBySessionId(
    state.unifiedTabsByWorktree,
    sessionId
  )) {
    const tab = structuredChatTabBySessionId(state.unifiedTabsByWorktree, workspaceId, sessionId)
    if (tab) {
      const target = structuredAgentSessionTargetForTab(state, tab)
      if (target) {
        return structuredAgentSessionStatusFeedKey(target)
      }
    }
  }
  return null
}

/** Parse a key from {@link nativeChatSessionBranchTargetKey} back to its runtime target. */
export function nativeChatSessionBranchTarget(key: string | null): RuntimeClientTarget | null {
  if (key === 'local') {
    return { kind: 'local' }
  }
  return key?.startsWith('environment:')
    ? { kind: 'environment', environmentId: key.slice('environment:'.length) }
    : null
}

/** Every chat the host has named, as parent links; the map is copy-on-write, so read it per change. */
export function nativeChatBranchLineageInputs(feed: NamingFeed): NativeChatBranchNodeInput[] {
  return [...feed.getNamingSnapshot().values()].map((note) => ({
    sessionId: note.sessionId,
    name: structuredChatShownName(feed, note.sessionId),
    parentSessionId: note.forkedFrom?.sessionId ?? null
  }))
}

/** Project one chat's real fork ancestry from the host's naming notes. */
export function nativeChatBranchLineageFromFeed(
  feed: NamingFeed,
  sessionId: string
): ReturnType<typeof nativeChatBranchLineage> {
  return nativeChatBranchLineage(nativeChatBranchLineageInputs(feed), sessionId)
}
