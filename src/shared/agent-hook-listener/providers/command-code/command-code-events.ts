import {
  normalizeAgentStatusPayload,
  type ParsedAgentStatusPayload
} from '../../../agent-status/contracts/agent-status-types'
import type { HookListenerState } from '../../listener-state'
import { resolveProviderTurnFields } from '../../provider-event-routing'

export function normalizeCommandCodeEvent(
  state: HookListenerState,
  eventName: unknown,
  promptText: string,
  paneKey: string,
  hookPayload: Record<string, unknown>
): ParsedAgentStatusPayload | null {
  const stateName =
    eventName === 'PreToolUse' || eventName === 'PostToolUse'
      ? 'working'
      : eventName === 'Stop'
        ? 'done'
        : null
  if (!stateName) {
    return null
  }

  return normalizeAgentStatusPayload({
    state: stateName,
    ...resolveProviderTurnFields(
      'command-code',
      state,
      paneKey,
      eventName,
      promptText,
      hookPayload
    ),
    agentType: 'command-code'
  })
}
