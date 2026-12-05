import { existsSync } from 'node:fs'
import { withProfileStateReadSnapshot } from '../../persistence/profile-state/database/profile-state-read-snapshot'
import { isRecord } from '../../persistence/profile-state/documents/profile-state-document-validation'
import { readProfileStateParsedSnapshot } from '../../persistence/profile-state/documents/profile-state-documents'
import SyncDatabase from '../../sqlite/sync-database'
import {
  orcaProfileStateReadFailure,
  type OrcaProfileStateReadResult
} from '../orca-profile-state-result'

const OPEN_TIMEOUT_MS = 2_000

function hasTable(db: SyncDatabase, name: string): boolean {
  const row = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name)
  return isRecord(row) && row.name === name
}

function readRawFallbackState(db: SyncDatabase): {
  state: Record<string, unknown>
  revision: number
} {
  return withProfileStateReadSnapshot(db, () => {
    if (!hasTable(db, 'profile_state_documents')) {
      throw new Error('Selected SQLite file does not contain profile_state_documents.')
    }
    let revision = 0
    if (hasTable(db, 'profile_state_meta')) {
      const metaRow = db
        .prepare("SELECT value FROM profile_state_meta WHERE key = 'revision'")
        .get()
      if (isRecord(metaRow) && typeof metaRow.value === 'string') {
        const parsedRevision = Number(metaRow.value)
        if (Number.isSafeInteger(parsedRevision) && parsedRevision >= 0) {
          revision = parsedRevision
        }
      }
    }
    const state: Record<string, unknown> = {}
    const rows = db
      .prepare('SELECT domain, payload FROM profile_state_documents ORDER BY rowid')
      .all()
    for (const row of rows) {
      if (!isRecord(row) || typeof row.domain !== 'string' || typeof row.payload !== 'string') {
        continue
      }
      try {
        state[row.domain] = JSON.parse(row.payload)
      } catch {
        // Ignore a single malformed domain row so other Orca settings still import cleanly.
      }
    }
    return { state, revision }
  })
}

/** Open only inside the foreign-SQLite worker so WAL recovery never stalls the runtime loop. */
export function readOrcaProfileState(dbPath: string): OrcaProfileStateReadResult {
  if (!existsSync(dbPath)) {
    return { status: 'missing' }
  }
  let db: SyncDatabase | null = null
  try {
    db = new SyncDatabase(dbPath, {
      readonly: true,
      fileMustExist: true,
      timeout: OPEN_TIMEOUT_MS
    })
    try {
      const snapshot = readProfileStateParsedSnapshot(db)
      return {
        status: 'ok',
        state: snapshot.state,
        revision: snapshot.revision
      }
    } catch {
      const fallback = readRawFallbackState(db)
      return {
        status: 'ok',
        state: fallback.state,
        revision: fallback.revision
      }
    }
  } catch (error) {
    return orcaProfileStateReadFailure(error instanceof Error ? error.message : String(error))
  } finally {
    db?.close()
  }
}
