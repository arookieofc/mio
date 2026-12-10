import type { AgentSessionExpiredAttachment } from '../../../shared/agent-session/failures/agent-session-expired-attachments'

export class AgentSessionAttachmentExpiredError extends Error {
  readonly expired: readonly AgentSessionExpiredAttachment[]

  constructor(expired: readonly AgentSessionExpiredAttachment[]) {
    super('A referenced chat attachment is no longer stored on this host.')
    this.name = 'AgentSessionAttachmentExpiredError'
    this.expired = expired
  }
}

export function isAgentSessionAttachmentExpiredError(
  error: unknown
): error is AgentSessionAttachmentExpiredError {
  return error instanceof AgentSessionAttachmentExpiredError
}
