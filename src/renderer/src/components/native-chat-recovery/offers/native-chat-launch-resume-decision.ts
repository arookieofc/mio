// Suppress competing continuation offers until the launch makes its resume decision and publishes resuming ids.

import { createVoidListeners } from '../../../../../shared/events/void-listeners'
import { useSyncExternalStore } from 'react'
import { useAppStore } from '../../../store/index'

let decided = false
const { listeners, subscribe } = createVoidListeners()

function getDecided(): boolean {
  return decided
}

export function markNativeChatLaunchResumeDecided(): void {
  if (!decided) {
    decided = true
    for (const listener of listeners) {
      listener()
    }
  }
}

/** Pending until launch decides while automatic resume is enabled or its setting has not loaded. */
export function useNativeChatLaunchResumePending(): boolean {
  const launchDecided = useSyncExternalStore(subscribe, getDecided, getDecided)
  const autoResume = useAppStore((state) => state.settings?.nativeChatResumeWorkOnRestart)
  return !launchDecided && autoResume !== false
}
