import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { useAppStateValue } from '@/store/retained-views/app-state-view'
import { getStructuredAgentSessionStatusFeed } from '@/runtime/native-chat/status/structured-agent-session-status-feed'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  nativeChatBranchLineageFromFeed,
  nativeChatSessionBranchTarget,
  nativeChatSessionBranchTargetKey
} from './native-chat-branch-lineage-reader'
import type { NativeChatBranchLineage } from './native-chat-branch-lineage-model'

export type NativeChatBranchLineageState = {
  /** False when no runtime serves the chat's host, so no naming notes can be read. */
  available: boolean
  /** Null when no open tab resolves the chat's host. */
  lineage: NativeChatBranchLineage | null
  /** Reads live when a popover opens; null while the chat's host is unknown. */
  read: (() => NativeChatBranchLineage) | null
}

function useNamingRevision(sessionId: string, target: RuntimeClientTarget | null): void {
  const feed = useMemo(
    () => (target ? getStructuredAgentSessionStatusFeed(target) : null),
    [target]
  )
  useEffect(() => feed?.activate(), [feed])
  const subscribe = useCallback(
    (listener: () => void) => (feed ? feed.subscribeSession(sessionId, listener) : () => undefined),
    [feed, sessionId]
  )
  useSyncExternalStore(
    subscribe,
    () => feed?.getAssociationRevision() ?? 0,
    () => 0
  )
}

/** The chat's real fork ancestry, waking when its host renames or republishes a fork. */
export function useNativeChatBranchLineage(
  sessionId: string | undefined
): NativeChatBranchLineageState {
  const targetKey = useAppStateValue((state) =>
    sessionId ? nativeChatSessionBranchTargetKey(state, sessionId) : null
  )
  // Why memo: the store selector must return a primitive; this rebuilds the target identity once.
  const target = useMemo(() => nativeChatSessionBranchTarget(targetKey), [targetKey])
  useNamingRevision(sessionId ?? '', target)
  const lineage = useMemo(() => {
    if (!sessionId || !target) {
      return null
    }
    return nativeChatBranchLineageFromFeed(getStructuredAgentSessionStatusFeed(target), sessionId)
    // useNamingRevision re-renders as naming notes arrive; the feed's map itself is mutable.
  }, [sessionId, target])
  const read = useMemo(
    () =>
      sessionId && target
        ? () =>
            nativeChatBranchLineageFromFeed(getStructuredAgentSessionStatusFeed(target), sessionId)
        : null,
    [sessionId, target]
  )
  return { available: target !== null, lineage, read }
}
