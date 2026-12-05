export function seededEntry(
  sessionId: string,
  clientMessageId: string,
  text: string,
  state: 'queued' | 'unconfirmed'
) {
  return {
    clientMessageId,
    sessionId,
    body: { kind: 'message', role: 'user', blocks: [{ type: 'text', text }] },
    previewUris: [],
    state,
    queuedAt: clientMessageId === 'op-head' ? 1 : 2,
    lastAttemptAt: null,
    // An earlier forced retry disables the automatic probe; only explicit Retry should move this head.
    retryAfterUnknownSubmittedAt: -1
  }
}

export function seedOutbox(sessionId: string, entries: unknown[]): void {
  localStorage.setItem(
    `mio:desktopStructuredAgentSessionOutbox:v1:${encodeURIComponent(sessionId)}`,
    JSON.stringify(entries)
  )
}
