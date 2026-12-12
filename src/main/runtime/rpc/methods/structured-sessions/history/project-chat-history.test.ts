import { describe, expect, it } from 'vitest'
import {
  agentSessionConversationView,
  type AgentSessionConversationView
} from '../../../../../../shared/agent-session/lifecycle/leases/agent-session-conversation-view'
import {
  agentSessionLeaseFixture,
  agentSessionRecordFixture
} from '../../../../../../shared/agent-session/lifecycle/records/agent-session-record.test-fixture'
import { listProjectChatHistory } from './project-chat-history'
import { chatPaneKey } from '../../../../../../shared/agent-session/view/structured-agent-session-projection'
import { createCanonicalSessionPaneResolver } from '../../../../orchestration/addressing/session-lineage/structured-session-lineage'

function record(
  sessionId: string,
  title: string,
  replacementSessionId?: string
): AgentSessionConversationView {
  return agentSessionConversationView({
    ...agentSessionRecordFixture(agentSessionLeaseFixture({ sessionId })),
    conversationName: title,
    ...(replacementSessionId
      ? {
          conversationCommand: {
            command: 'clear' as const,
            phase: 'committed' as const,
            operationId: 'op-1',
            state: 'completed' as const,
            callerKey: 'caller-1',
            replacementSessionId
          }
        }
      : {})
  })
}

describe('listProjectChatHistory lineage', () => {
  it('attaches the durable parent pane key to worker entries only', () => {
    const worker = record('worker-session-1', 'Review evidence')
    const plain = record('plain-session-1', 'My chat')
    const parentPaneKeyBySession = new Map([['worker-session-1', chatPaneKey('parent-session-1')]])
    const entries = listProjectChatHistory(
      [worker, plain],
      new Set(),
      () => true,
      parentPaneKeyBySession
    )
    expect(entries.find((entry) => entry.sessionId === 'worker-session-1')?.parentPaneKey).toBe(
      chatPaneKey('parent-session-1')
    )
    expect(
      entries.find((entry) => entry.sessionId === 'plain-session-1')?.parentPaneKey
    ).toBeUndefined()
  })

  it('resolves /clear lineage roots to the successor pane key', () => {
    const root = record('root-session-1', 'old', 'successor-session-1')
    const successor = record('successor-session-1', 'new')
    const records = new Map([
      ['root-session-1', root],
      ['successor-session-1', successor]
    ])
    const store = {
      getRecord: (id: string) => records.get(id) ?? null,
      listRecords: () => [...records.values()]
    }
    const resolve = createCanonicalSessionPaneResolver(store)
    expect(resolve('root-session-1')).toBe(chatPaneKey('successor-session-1'))
    expect(resolve('successor-session-1')).toBe(chatPaneKey('successor-session-1'))
  })
})
