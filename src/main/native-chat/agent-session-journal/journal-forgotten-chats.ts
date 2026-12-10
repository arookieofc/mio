import type Database from '../../sqlite/sync-database'

// Written with the record's deletion, so a crash before every page ran still finishes the rows.
// The chat's `journal.legacy-revision:` key stays, so the older journal never brings it back.
export const FORGOTTEN_CHAT_KEY = 'journal.forgotten-chat:'

/** Forgotten chats whose rows are still being deleted, after `after` in id order. */
export function readForgottenJournalChats(db: Database.Database, after: string | null): string[] {
  return db
    .prepare(`SELECT substr(key,?1) AS session_id FROM agent_session_store_meta
      WHERE key>?2 AND key<?3 ORDER BY key LIMIT 16`)
    .all(
      FORGOTTEN_CHAT_KEY.length + 1,
      `${FORGOTTEN_CHAT_KEY}${after ?? ''}`,
      `${FORGOTTEN_CHAT_KEY.slice(0, -1)};`
    )
    .map((row) => String(row.session_id))
}
