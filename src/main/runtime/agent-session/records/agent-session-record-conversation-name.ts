import { normalizeAgentSessionConversationName } from '../../../../shared/agent-session/conversation-naming/agent-session-conversation-name'
import type { AgentSessionRecord } from '../../../../shared/agent-session/lifecycle/agent-session-record'

/** Names are durable metadata, not ownership; normalize without contending on the writer fence. */
export function setAgentSessionRecordConversationName(
  record: AgentSessionRecord,
  name: string | null,
  now: number
): AgentSessionRecord {
  const normalized = name === null ? null : normalizeAgentSessionConversationName(name)
  if ((record.conversationName ?? null) === normalized) {
    return record
  }
  const next = { ...record, updatedAt: now }
  if (normalized === null) {
    delete next.conversationName
    return next
  }
  next.conversationName = normalized
  return next
}

/** How a user's name write lands: `rename` always wins; `legacy-alias` (a window's tab rename
 *  from before names were saved here) only replaces a name Mio chose, so a late or replayed
 *  upload never overwrites a rename the user made since. `release` drops a user name the chat
 *  still bears as `name`, handing it back to automatic naming. */
export type AgentSessionUserNameWrite = 'rename' | 'legacy-alias' | 'release'

export function setAgentSessionRecordUserName(
  record: AgentSessionRecord,
  name: string,
  write: AgentSessionUserNameWrite,
  now: number
): { record: AgentSessionRecord; applied: boolean } {
  const normalized = normalizeAgentSessionConversationName(name)
  if (write === 'release') {
    const released = releaseAgentSessionRecordUserName(record, name, now)
    return { record: released, applied: released !== record }
  }
  if (
    normalized === null ||
    (write === 'legacy-alias' && record.conversationNameSource === 'user')
  ) {
    return { record, applied: false }
  }
  if (record.conversationName === normalized && record.conversationNameSource === 'user') {
    return { record, applied: true }
  }
  return {
    record: {
      ...record,
      conversationName: normalized,
      conversationNameSource: 'user',
      updatedAt: now
    },
    applied: true
  }
}

/** Only while the chat still bears `name`, so a rename the user made since stays. */
function releaseAgentSessionRecordUserName(
  record: AgentSessionRecord,
  name: string,
  now: number
): AgentSessionRecord {
  if (record.conversationNameSource !== 'user' || record.conversationName !== name) {
    return record
  }
  const { conversationName: _name, conversationNameSource: _source, ...rest } = record
  return { ...rest, updatedAt: now }
}

export type CompareAndSetConversationName = (
  sessionId: string,
  name: string | null,
  expected: string | null,
  contextId?: string | null
) => Promise<AgentSessionRecord | null>
