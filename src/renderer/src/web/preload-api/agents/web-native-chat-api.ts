import type { NativeChatApi } from '../../../../../shared/desktop-api/api/native-chat/native-chat-api'
import { buildNativeChatUnsubscribe } from '../../../../../shared/native-chat/transcript/streaming/native-chat-stream-unsubscribe'
import { parseRuntimeNativeChatReadSessionResult } from '@/components/native-chat/session/terminal/read/native-chat-runtime-contract'
import { RuntimeNativeChatFrameReceiver } from '@/components/native-chat/session/terminal/read/native-chat-frame-receiver'
import { translate } from '@/i18n/i18n'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import {
  getClientForEnvironment,
  requireActiveEnvironmentOrNull
} from '../../runtime/client/web-runtime-session'

export function createWebNativeChatApi(): NativeChatApi {
  return {
    // The full output stays on the host that ran the agent; the web client shows the message.
    getConversationNameFailureOutput: async () => null,
    readSession: async (agent, sessionId, limit, transcriptPath) =>
      parseRuntimeNativeChatReadSessionResult(
        await callRuntimeResult<unknown>('nativeChat.readSession', {
          agent,
          sessionId,
          limit,
          transcriptPath,
          capabilities: { transcriptSourceOrder: 1 }
        })
      ),
    subscribe: (args, onFrame) => {
      // No paired runtime yet: return a no-op teardown so the chat view mounts cleanly; only the not-paired case is swallowed.
      const environment = requireActiveEnvironmentOrNull()
      if (!environment) {
        onFrame({
          type: 'snapshot',
          messages: [],
          hasMore: false,
          error: translate(
            'components.native-chat.state.pairHost',
            'Pair a host to view agent chat history.'
          )
        })
        return () => {}
      }
      let handle: { unsubscribe: () => void } | null = null
      let cancelled = false
      const frames = new RuntimeNativeChatFrameReceiver(onFrame, args)
      void getClientForEnvironment(environment)
        .subscribe(
          'nativeChat.subscribe',
          {
            agent: args.agent,
            sessionId: args.sessionId,
            subscriptionId: args.subscriptionId,
            transcriptPath: args.transcriptPath,
            limit: args.limit,
            capabilities: { transcriptPending: 1, transcriptSourceOrder: 1 }
          },
          {
            onResponse: (response) => {
              if (cancelled) {
                return
              }
              if (!response.ok) {
                if (!frames.receivedInitial) {
                  frames.fail(() => response.error.message)
                }
                return
              }
              frames.receive(response.result)
            }
          },
          {
            // Unsubscribe reaps the watcher on view toggle; pane tokens prevent cross-pane teardown.
            buildUnsubscribe: () =>
              buildNativeChatUnsubscribe(args.agent, args.sessionId, args.subscriptionId)
          }
        )
        .then((h) => {
          if (cancelled) {
            h.unsubscribe()
          } else {
            handle = h
          }
        })
        .catch((err: unknown) => {
          if (!cancelled && !frames.receivedInitial) {
            frames.fail(() => (err instanceof Error ? err.message : String(err)))
          }
        })
      return () => {
        cancelled = true
        handle?.unsubscribe()
      }
    }
  }
}
