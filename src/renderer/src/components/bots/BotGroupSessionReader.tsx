import { memo, useEffect, useMemo } from 'react'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useStructuredAgentSession } from '../native-chat/session/structured/use-structured-agent-session'
import type { BotGroupTurn } from '../../../../shared/bots/bot-group'
import {
  createBotGroupSessionViewHook,
  type BotGroupSessionView
} from '../../../../shared/bots/use-bot-group-session-view'

export type BotGroupSession = BotGroupSessionView<ReturnType<typeof useStructuredAgentSession>>
const useSessionView = createBotGroupSessionViewHook({ useEffect, useMemo })
export const BotGroupSessionReader = memo(function BotGroupSessionReader({
  target,
  turn,
  visible,
  report
}: {
  /** The group's host, which runs its members' sessions. */
  target: RuntimeClientTarget
  turn: Pick<BotGroupTurn, 'sessionId' | 'agent'> & { operationIds: readonly string[] }
  visible: boolean
  report: (sessionId: string, session: BotGroupSession | null) => void
}): null {
  const controller = useStructuredAgentSession({
    sessionId: turn.sessionId,
    agent: turn.agent,
    target,
    isVisible: visible,
    queueFollowUps: true
  })
  const journal = useMemo(
    () => ({ items: controller.journalItems, submissions: controller.submissions }),
    [controller.journalItems, controller.submissions]
  )
  const { readCurrent, hasOlder, loadingOlder, loadOlder } = controller
  useSessionView({
    sessionId: turn.sessionId,
    operationIds: turn.operationIds,
    session: controller,
    journal,
    canLoadEarlier: readCurrent && hasOlder && !loadingOlder,
    loadEarlier: loadOlder,
    report
  })
  return null
})
