import type { JournalWriterCommit } from '../../native-chat/agent-session-journal/journal-writer-changes'
import type { GitPushUpdate } from './git-push-update-lines'
import type { PRChatOpened } from './pr-chat-action-recorder'

/** `done`: verified (its action already saved) or terminal; the row ends when all are. */
export type PRPendingObligation = (
  | { kind: 'opened'; target: PRChatOpened }
  | { kind: 'pushed'; target: { branch: string }; evidence: Omit<GitPushUpdate, 'branch'> }
) & { done?: true }

export type PRPendingActionRow = {
  chatId: string
  anchor: { itemId: string; revision: number }
  obligations: PRPendingObligation[]
  finishedAt: number
  resolveDeadlineAt: number
  verifyDeadlineAt: number
  attempts: number
}

/** A committed batch that finished a call, so it may have captured work to resume. */
export function finishesPRActionCall(commit: JournalWriterCommit | undefined): boolean {
  return (
    commit?.publication?.items.some(
      ({ body }) =>
        body.kind === 'tool-call' && (body.state === 'completed' || body.state === 'failed')
    ) === true
  )
}

export function openPRPendingObligations(row: PRPendingActionRow): number[] {
  return row.obligations.flatMap((obligation, index) => (obligation.done ? [] : [index]))
}

/** The key due reads exclude a running row by. */
export function prPendingActionKey(row: PRPendingActionRow): string {
  return `${row.chatId}\0${row.anchor.itemId}`
}
