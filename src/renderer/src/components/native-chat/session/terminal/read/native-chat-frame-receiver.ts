import type {
  NativeChatAppendedMessages,
  NativeChatSubscribeArgs,
  NativeChatSubscriptionFrame
} from '../../../../../../../shared/desktop-api/api/native-chat/native-chat-api'
import { parseRuntimeNativeChatTurnLifecycle } from './native-chat-runtime-contract'

export class RuntimeNativeChatFrameReceiver {
  receivedInitial = false

  constructor(
    private readonly onFrame: (frame: NativeChatSubscriptionFrame) => void,
    private readonly options: Pick<NativeChatSubscribeArgs, 'limit'>
  ) {}

  fail(readError: () => string): void {
    this.receivedInitial = true
    const onFrame = this.onFrame
    onFrame({ type: 'snapshot', messages: [], hasMore: false, error: readError() })
  }

  receive(value: unknown): void {
    const onFrame = this.onFrame
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: Preserve the RPC frame contract and legacy field tolerance; validate frame kind, message array and lifecycle below.
    const frame = value as {
      type?: string
      messages?: NativeChatAppendedMessages
      hasMore?: boolean
      error?: string
      lifecycle?: unknown
      pending?: boolean
    }
    const lifecycle = parseRuntimeNativeChatTurnLifecycle(frame?.lifecycle)
    const pending = frame?.pending === true
    if (
      (frame?.type === 'appended' || frame?.type === 'snapshot' || frame?.type === 'replacement') &&
      Array.isArray(frame.messages)
    ) {
      if (!this.receivedInitial) {
        if (!pending) {
          this.receivedInitial = true
        }
        onFrame({
          type: 'snapshot',
          messages: frame.messages,
          hasMore: frame.hasMore ?? frame.messages.length >= (this.options.limit ?? 300),
          ...(frame.error ? { error: frame.error } : {}),
          ...(lifecycle ? { lifecycle } : {}),
          ...(pending ? { pending: true } : {})
        })
      } else if (frame.type === 'snapshot') {
        onFrame({
          type: 'snapshot',
          messages: frame.messages,
          hasMore: frame.hasMore ?? false,
          ...(frame.error ? { error: frame.error } : {}),
          ...(lifecycle ? { lifecycle } : {}),
          ...(pending ? { pending: true } : {})
        })
      } else {
        onFrame(
          frame.type === 'replacement'
            ? {
                type: 'replacement',
                messages: frame.messages,
                hasMore: frame.hasMore ?? false,
                ...(lifecycle ? { lifecycle } : {})
              }
            : {
                type: 'appended',
                messages: frame.messages,
                ...(lifecycle ? { lifecycle } : {})
              }
        )
      }
    } else if (!this.receivedInitial) {
      this.receivedInitial = true
      onFrame({
        type: 'snapshot',
        messages: [],
        hasMore: false,
        ...(frame?.error ? { error: frame.error } : {})
      })
    }
  }
}
