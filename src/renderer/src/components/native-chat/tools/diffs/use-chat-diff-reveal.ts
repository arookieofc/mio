import { useEffect, useRef } from 'react'
import { useLatestLayoutRefEffectAlways } from '@/hooks/useLatestRef'
import type { NativeChatDiffTarget } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import {
  dispatchSubagentDiffReveal,
  registerChatDiffRevealHandler,
  registerSubagentDiffRevealHandler
} from '@/store/native-chat/chat-turn-diffs-store'
export function useChatDiffReveal(
  isVisible: boolean,
  subagentId: string | null,
  sourceTabId: string | undefined,
  turnDiffTabId: string | undefined,
  scopeOpen: ((id: string) => void) | undefined,
  revealDiff: (target: NativeChatDiffTarget) => void,
  expandedTurnIds: ReadonlySet<string>,
  toggleExpandedTurn: (key: string) => void
) {
  const expandedTurnIdsRef = useRef(expandedTurnIds)
  useLatestLayoutRefEffectAlways(expandedTurnIdsRef, expandedTurnIds)
  useEffect(() => {
    if (!isVisible) {
      return undefined
    }
    if (subagentId === null && sourceTabId) {
      const tabId = sourceTabId
      return registerChatDiffRevealHandler(tabId, (target, turnKey) => {
        const subagent = target.subagentSections?.at(-1)
        if (subagent && scopeOpen) {
          dispatchSubagentDiffReveal(tabId, subagent, target)
          scopeOpen(subagent)
          return
        }
        if (turnKey && !expandedTurnIdsRef.current.has(turnKey)) {
          toggleExpandedTurn(turnKey)
        }
        revealDiff(target)
      })
    }
    if (subagentId !== null && turnDiffTabId) {
      return registerSubagentDiffRevealHandler(turnDiffTabId, subagentId, revealDiff)
    }
    return undefined
  }, [isVisible, revealDiff, scopeOpen, subagentId, toggleExpandedTurn, sourceTabId, turnDiffTabId])
}
