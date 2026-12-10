// Lightweight journal database presence check & shared pragma helper; full open/migration/transaction
// code lives in journal-database-worker.ts so Electron main does not load worker-only SQLite schemas.

import Database from '../../../sqlite/sync-database'
import { readForgottenJournalChats } from '../journal-forgotten-chats'
import { JOURNAL_SIZE_LIMIT_BYTES } from './journal-database-paths'
export { JOURNAL_SIZE_LIMIT_BYTES }

export const JOURNAL_BUSY_TIMEOUT_MS = 5000

export type OpenJournalDatabase = {
  db: Database.Database
  readOnly: boolean
}

export function journalPragmaNumber(db: Database.Database, name: string): number {
  return Number(db.pragma(name, { simple: true }) ?? 0)
}

export function journalDatabaseHoldsAgentSessions(dbPath: string): boolean {
  const db = new Database(dbPath, { readonly: true, fileMustExist: true })
  try {
    const tables = new Set(
      db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map(({ name }) => name)
    )
    return (
      ['agent_session_records', 'agent_session_tabs'].some(
        (table) =>
          tables.has(table) && db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get() !== undefined
      ) ||
      // Deleted chats whose rows are still being removed: opening the store finishes them.
      (tables.has('agent_session_store_meta') && readForgottenJournalChats(db, null).length > 0)
    )
  } finally {
    db.close()
  }
}
