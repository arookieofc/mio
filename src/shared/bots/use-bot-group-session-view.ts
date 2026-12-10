import type * as React from 'react'
import {
  botGroupOperationAdmitted,
  createBotGroupJournalIndexer,
  type indexBotGroupJournal
} from './bot-group'

export type BotGroupSessionView<Session> = Session & {
  groupTurnItems: ReturnType<typeof indexBotGroupJournal>
}

export function createBotGroupSessionViewHook({
  useEffect,
  useMemo
}: Pick<typeof React, 'useEffect' | 'useMemo'>) {
  return function useBotGroupSessionView<Session>({
    sessionId,
    operationIds,
    session,
    journal,
    canLoadEarlier,
    loadEarlier,
    report
  }: {
    sessionId: string
    operationIds: readonly string[]
    session: Session
    journal: Parameters<typeof indexBotGroupJournal>[0]
    canLoadEarlier: boolean
    loadEarlier: () => unknown
    report: (sessionId: string, view: BotGroupSessionView<Session> | null) => void
  }): void {
    const { items, submissions } = journal
    const indexJournal = useMemo(() => createBotGroupJournalIndexer(), [])
    const groupTurnItems = useMemo(
      () => indexJournal({ items, submissions }, operationIds),
      [indexJournal, items, submissions, operationIds]
    )
    useEffect(() => {
      // Only admitted operations can have older rows to find.
      if (
        canLoadEarlier &&
        operationIds.some(
          (id) => groupTurnItems(id).length === 0 && botGroupOperationAdmitted(journal, id)
        )
      ) {
        void loadEarlier()
      }
    }, [canLoadEarlier, loadEarlier, operationIds, groupTurnItems, journal])
    const view = useMemo(() => ({ ...session, groupTurnItems }), [session, groupTurnItems])
    useEffect(() => {
      report(sessionId, view)
    }, [sessionId, report, view])
    useEffect(() => () => report(sessionId, null), [sessionId, report])
  }
}
