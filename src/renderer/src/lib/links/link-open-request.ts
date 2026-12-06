import { cancelPendingEditorLineRevealFrames } from '@/store/slices/editor/focus/editor-focus-reveal'
import { createVoidListenerSubscription } from '../../../../shared/events/listener-set'

let latestRequestId = 0
const listeners = new Set<() => void>()

export const subscribeLinkOpenRequests = createVoidListenerSubscription(listeners)

/** All link surfaces supersede pending opens and line reveals together. */
export function beginLinkOpenRequest(): () => boolean {
  const requestId = ++latestRequestId
  cancelPendingEditorLineRevealFrames()
  for (const listener of listeners) {
    listener()
  }
  return () => requestId === latestRequestId
}
