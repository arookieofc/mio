import { join } from 'node:path'

const JOURNAL_DATABASE_FILE = 'agent-session-journal.db'

export function journalDatabasePath(stateDirectory: string): string {
  return join(stateDirectory, JOURNAL_DATABASE_FILE)
}

export function journalDomainDatabasePath(stateDirectory: string): string {
  return join(stateDirectory, 'agent-session-domain.db')
}

export const JOURNAL_SIZE_LIMIT_BYTES = 128 * 1024 * 1024

/** The Mio version that copied this profile; its original journal stays until a later version runs. */
export const JOURNAL_LEGACY_CONVERTED_BY = 'journal.legacy-converted-by.v1'

/** This host's own release: the desktop's, or the bundle miod stamps for itself at start. */
export function journalRunningMioVersion(): string | null {
  return process.env.MIO_APP_VERSION?.trim() || null
}
