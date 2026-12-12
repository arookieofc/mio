import type { AgentSessionRecord } from '../lifecycle/agent-session-record'

export const PROJECT_CHAT_HISTORY_RUNTIME_CAPABILITY =
  'agent-session.project-chat-history.v1' as const

export type ProjectChatHistoryEntry = {
  sessionId: string
  workspaceId: string
  agent: AgentSessionRecord['provider']
  title: string | null
  createdAt: number
  lastActivityAt: number
}
