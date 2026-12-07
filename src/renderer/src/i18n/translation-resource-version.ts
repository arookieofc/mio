import { createVoidListenerSubscription } from '../../../shared/events/listener-set'

let version = 0
const listeners = new Set<() => void>()

export function getTranslationResourceVersion(): number {
  return version
}

export function advanceTranslationResourceVersion(): void {
  version += 1
  for (const listener of listeners) {
    listener()
  }
}

export const subscribeTranslationResourceVersion = createVoidListenerSubscription(listeners)
