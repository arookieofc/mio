import { useMemo, useLayoutEffect, useRef } from 'react'
import {
  resetChatTurnDiffs,
  rememberFocusedChatTab
} from '@/store/native-chat/chat-turn-diffs-store'
import type { NativeChatTurnDiffSource } from './use-native-chat-turn-diffs'
export function useChatDiffSource(
  tabId: string,
  sessionId: string | null,
  fileLinkContext: NativeChatTurnDiffSource['fileLinkContext'],
  owner: string | null,
  resetKey: string,
  focused: boolean,
  empty: boolean
) {
  const source = useMemo(
    () => ({
      tabId,
      sessionId,
      fileLinkContext,
      worktreeId: fileLinkContext?.worktreeId ?? owner,
      resetKey
    }),
    [tabId, sessionId, fileLinkContext, owner, resetKey]
  )
  const previous = useRef(source)
  useLayoutEffect(() => {
    if (
      empty ||
      previous.current.tabId !== tabId ||
      previous.current.sessionId !== sessionId ||
      previous.current.resetKey !== resetKey
    ) {
      resetChatTurnDiffs(previous.current.tabId)
    }
    if (focused) {
      rememberFocusedChatTab(source.worktreeId, tabId)
    }
    previous.current = source
  }, [focused, empty, resetKey, sessionId, source, tabId])
  return source
}
