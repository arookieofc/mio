import { chmodSync } from 'node:fs'

/** Restrict a SQLite database and its sidecars to the owning user. */
export function hardenSqliteDatabaseFiles(dbPath: (string & {}) | ':memory:'): void {
  if (dbPath === ':memory:' || process.platform === 'win32') {
    // Windows uses current-user userData DACLs; POSIX mode bits have no effect.
    return
  }
  for (const path of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
    try {
      chmodSync(path, 0o600)
    } catch {
      // Missing sidecars or network filesystems may reject chmod; hardening must not prevent DB startup.
    }
  }
}
