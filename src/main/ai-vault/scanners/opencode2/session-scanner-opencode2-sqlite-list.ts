import type { AiVaultScanIssue } from '../../../../shared/ai-vault/contracts/ai-vault-types'
import type { SessionFileCandidate } from '../../session-scanner-types'
import { errorMessage } from '../../../../shared/errors/error-message'
import SyncDatabase from '../../../sqlite/sync-database'
import {
  dedupeOpenCodeSqliteCandidates,
  openCodeSqliteRowCandidate,
  readOpenCodeSqliteSessionRows
} from '../opencode/sqlite/session-scanner-opencode-sqlite-metadata'

function openReadonlyDatabase(dbPath: string): SyncDatabase {
  const db = new SyncDatabase(dbPath, { readonly: true, fileMustExist: true })
  db.pragma('query_only = ON')
  return db
}

/** Skip databases without readable v2 session tables; report query failures as scan issues. */
export async function listOpenCode2SqliteSessions(args: {
  dbPaths: readonly string[]
  limit: number
  issues: AiVaultScanIssue[]
  /** Lists only sessions whose directory is in scope, newest `limit` of them. */
  scopePaths?: readonly string[]
}): Promise<SessionFileCandidate[]> {
  const candidates: SessionFileCandidate[] = []
  for (const dbPath of args.dbPaths) {
    let db: SyncDatabase | null = null
    try {
      db = openReadonlyDatabase(dbPath)
      const rows = readOpenCodeSqliteSessionRows(
        db,
        'session_v2',
        args.limit,
        args.scopePaths,
        dbPath
      )
      for (const row of rows) {
        candidates.push(openCodeSqliteRowCandidate(row, dbPath, 'opencode2'))
      }
    } catch (err) {
      args.issues.push({
        agent: 'opencode2',
        path: dbPath,
        message: errorMessage(err)
      })
    } finally {
      db?.close()
    }
  }
  return dedupeOpenCodeSqliteCandidates(candidates, 'opencode2')
}
