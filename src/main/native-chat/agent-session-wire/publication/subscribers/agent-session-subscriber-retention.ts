import type { SubscriberDeliveryRetention } from './agent-session-subscriber-delivery-lane'

type RetentionSource = { retention(counted: Set<object>): SubscriberDeliveryRetention[] }

const sources = new Set<WeakRef<RetentionSource>>()

export function trackSubscriberRetention(source: RetentionSource): void {
  sources.add(new WeakRef(source))
}
