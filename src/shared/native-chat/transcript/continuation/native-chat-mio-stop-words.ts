import type { AgentSessionMioStopCause } from '../../../agent-session/lifecycle/stopping/agent-session-mio-stop'
import { joinSentences } from '../../../text/sentence-joining'

/** English pieces; desktop translates each with the same fallback, the phone keeps English. */
export const NATIVE_CHAT_MIO_STOP_COPY = {
  update: 'Mio on {{machine}} restarted for an update while this response was in progress.',
  quit: 'Mio on {{machine}} was closed while this response was in progress.',
  crash: 'Mio on {{machine}} stopped unexpectedly while this response was in progress.',
  // A remote graceful stop is a server stop or a shared desktop's quit; "stopped" is true of both.
  remote: 'Mio on {{machine}} stopped while this response was in progress.',
  canContinue: 'You can continue in this conversation.',
  unnamedServer: 'the remote server'
} as const

export type NativeChatMioStopCopyId = keyof typeof NATIVE_CHAT_MIO_STOP_COPY
export type NativeChatMioStopSay = (id: NativeChatMioStopCopyId, machine?: string) => string

export const sayNativeChatMioStopEnglish: NativeChatMioStopSay = (id, machine) =>
  machine === undefined
    ? NATIVE_CHAT_MIO_STOP_COPY[id]
    : NATIVE_CHAT_MIO_STOP_COPY[id].replace('{{machine}}', () => machine)

/** Base wording on host continuation support so the sentence stays stable as the button changes. */
export function nativeChatMioStopRowText(
  cause: AgentSessionMioStopCause,
  machine: string,
  options: { continueAvailable: boolean; remoteHost: boolean },
  say: NativeChatMioStopSay = sayNativeChatMioStopEnglish
): string {
  const stopped = say(cause === 'quit' && options.remoteHost ? 'remote' : cause, machine)
  return options.continueAvailable ? stopped : joinSentences([stopped, say('canContinue')])
}
