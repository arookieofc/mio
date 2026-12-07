import { recordAgentStartTelemetry } from '../ipc/pty/pane/spawn-telemetry'
import { randomUUID } from 'node:crypto'
import type {
  StructuredChatStartTelemetryEvent,
  StructuredChatPromptTelemetryEvent,
  StructuredChatTelemetryEvent
} from '../../shared/agent-session/requests/structured-chat-dispatch-telemetry'
import { isTelemetryInitialized, track } from './client'
import type { EventProps } from '../../shared/telemetry/telemetry-event-classification'

type TelemetryListener = (event: StructuredChatTelemetryEvent, callerKey: string) => void
const remoteListeners = new Set<TelemetryListener>()

/** Live, best-effort delivery; outcomes settled without the caller connected are not replayed. */
export function subscribeStructuredChatTelemetry(listener: TelemetryListener): () => void {
  remoteListeners.add(listener)
  return () => remoteListeners.delete(listener)
}

/** A paired owner retains consent authority even when this host also runs a desktop. */
export function recordStructuredChatPromptAccepted(
  source: EventProps<'native_chat_prompt_submitted'>,
  ownerKey: string | undefined
): void {
  if (ownerKey) {
    const event: StructuredChatPromptTelemetryEvent = {
      type: 'structuredChatPromptAccepted',
      id: randomUUID(),
      agent_kind: source.agent_kind,
      client: source.client
    }
    relayStructuredChatTelemetry(event, ownerKey)
  } else if (isTelemetryInitialized()) {
    track('native_chat_prompt_submitted', source)
  }
}

export function recordStructuredChatAgentStart(
  telemetry: Pick<
    StructuredChatStartTelemetryEvent,
    'agent_kind' | 'launch_source' | 'request_kind'
  >,
  readCaller: () => string | undefined
): void {
  try {
    if (recordAgentStartTelemetry(telemetry, 'structured') || isTelemetryInitialized()) {
      return
    }
    const callerKey = readCaller()
    if (!callerKey) {
      return
    }
    relayStructuredChatTelemetry(
      { type: 'structuredChatAgentStart', id: randomUUID(), ...telemetry },
      callerKey
    )
  } catch {
    // Telemetry must not change a proved start outcome.
  }
}

function relayStructuredChatTelemetry(
  event: StructuredChatTelemetryEvent,
  callerKey: string
): void {
  for (const listener of remoteListeners) {
    try {
      listener(event, callerKey)
    } catch {
      // A disconnected client must not prevent delivery to other desktops.
    }
  }
}
