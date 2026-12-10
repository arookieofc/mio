import { spawnWorkerThread } from '../worker-threads/worker-thread-spawn'
import { ForeignSqliteReaderClient } from './foreign-sqlite-reader-client'
import { locateForeignSqliteReaderEntry } from './foreign-sqlite-reader-entry-path'
import type { OrcaProfileStateReadResult } from './orca-profile-state-result'

let sharedClient: Promise<ForeignSqliteReaderClient> | null = null

async function getClient(): Promise<ForeignSqliteReaderClient> {
  if (!sharedClient) {
    const pending = locateForeignSqliteReaderEntry(__dirname).then((workerPath) => {
      if (!workerPath && sharedClient === pending) {
        sharedClient = null
      }
      return new ForeignSqliteReaderClient({
        workerFactory: () => {
          if (!workerPath) {
            throw new Error(`Foreign SQLite reader entry not found under ${__dirname}`)
          }
          return spawnWorkerThread(workerPath, { name: 'mio-foreign-sqlite-reader' })
        }
      })
    })
    sharedClient = pending
  }
  return sharedClient
}

export async function readOrcaProfileStateViaWorker(
  dbPath: string
): Promise<OrcaProfileStateReadResult> {
  const client = await getClient()
  return client.readOrcaProfileState(dbPath)
}
