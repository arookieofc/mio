// The host records quit/update/crash on the cut-turn row for Continue. Unknown wire causes retain the row's words without a named cause.

export const AGENT_SESSION_MIO_STOP_CAUSES = ['update', 'quit', 'crash'] as const
/** The row's presentation, so a client that re-words host rows it can't name passes it through. */
export const AGENT_SESSION_MIO_STOP_PRESENTATION = 'mio-stop'
export type AgentSessionMioStopCause = (typeof AGENT_SESSION_MIO_STOP_CAUSES)[number]
export type AgentSessionMioStop = { cause: AgentSessionMioStopCause }

export function isAgentSessionMioStopCause(value: unknown): value is AgentSessionMioStopCause {
  return AGENT_SESSION_MIO_STOP_CAUSES.some((cause) => cause === value)
}

/** The stop a row states, when this build knows its cause. */
export function readAgentSessionMioStop(value: unknown): AgentSessionMioStop | undefined {
  const cause =
    typeof value === 'object' && value !== null && 'cause' in value ? value.cause : undefined
  return isAgentSessionMioStopCause(cause) ? { cause } : undefined
}
