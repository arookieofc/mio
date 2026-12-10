import { createListenerSubscription } from '../../../../../shared/events/listener-set'
import type { WorkspaceSleepNotice } from '../../../../../shared/workspace/lifecycle/workspace-sleep'

const listeners = new Set<(notice: WorkspaceSleepNotice) => void>()

/** A paired web client has no main to announce its sleeps; its own sleep call announces them. */
export const subscribeWebWorkspaceSleep = createListenerSubscription(listeners)

export function emitWebWorkspaceSleep(notice: WorkspaceSleepNotice): void {
  for (const listener of listeners) {
    listener(notice)
  }
}
