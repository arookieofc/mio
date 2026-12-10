import { expect, it } from 'vitest'
import type { NativeChatSubscriptionFrame } from '../../../../../../../shared/desktop-api/api/native-chat/native-chat-api'
import { RuntimeNativeChatFrameReceiver } from './native-chat-frame-receiver'

it('keeps pending frames unsettled until the first authoritative snapshot', () => {
  const output: NativeChatSubscriptionFrame[] = []
  const receiver = new RuntimeNativeChatFrameReceiver((frame) => output.push(frame), { limit: 0 })
  receiver.receive({ type: 'appended', messages: [], pending: true })
  expect(receiver.receivedInitial).toBe(false)
  receiver.receive({ type: 'replacement', messages: [] })
  expect(receiver.receivedInitial).toBe(true)
  receiver.receive({ type: 'appended', messages: [] })
  receiver.receive({ type: 'replacement', messages: [] })
  receiver.receive(null)
  expect(output).toEqual([
    { type: 'snapshot', messages: [], hasMore: true, pending: true },
    { type: 'snapshot', messages: [], hasMore: true },
    { type: 'appended', messages: [] },
    { type: 'replacement', messages: [], hasMore: false }
  ])
})
