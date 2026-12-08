import { Clock, CornerDownRight, Pause, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import {
  nativeChatSteerDeliveryState,
  type NativeChatSteerDeliveryState
} from './native-chat-steer-delivery-state'
import type { QueuedMessageCard } from '../../../../../shared/agent-session/view/structured-agent-session-queued-cards'
import type { QueuedMessagesPendingAction } from './use-structured-agent-session-queued-messages'

const RECEIPT_ICONS: Record<NativeChatSteerDeliveryState, LucideIcon> = {
  queued: Clock,
  steering: CornerDownRight,
  sending: CornerDownRight,
  held: Pause
}

function receiptLabel(state: NativeChatSteerDeliveryState, t: Translate): string {
  switch (state) {
    case 'queued':
      return t('components.native-chat.queuedMessages.deliveryQueued', 'Queued for the next turn')
    case 'steering':
      return t('components.native-chat.queuedMessages.deliverySteering', 'Steering now')
    case 'sending':
      return t('components.native-chat.queuedMessages.deliverySending', 'Sending now')
    case 'held':
      return t('components.native-chat.queuedMessages.deliveryHeld', 'Held until the chat is ready')
  }
}

/** What the host's queue props say will happen to this card; never a delivered receipt. */
export function NativeChatSteerDeliveryReceipt({
  hold,
  steerHeld,
  pending
}: {
  hold: QueuedMessageCard['hold']
  steerHeld: boolean
  pending: QueuedMessagesPendingAction | null
}): React.JSX.Element {
  const t = useTranslate()
  const state = nativeChatSteerDeliveryState({ hold, steerHeld, pending })
  const Icon = RECEIPT_ICONS[state]
  return (
    <p
      data-native-chat-steer-receipt={state}
      className={cn(
        'flex items-center gap-1 text-2xs text-muted-foreground',
        state === 'steering' && 'text-chat-foreground-strong',
        state === 'held' && 'text-chat-warning'
      )}
    >
      <Icon aria-hidden className="size-3 shrink-0" />
      <span aria-live="polite">{receiptLabel(state, t)}</span>
    </p>
  )
}
