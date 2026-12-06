import { removeTree } from '../../../shared/file-write/windows-transient-lock-removal'

/** Async lock retries keep scanner/server deadlines responsive after all workers have retired. */
export async function removeSessionSearchDatabaseAsync(path: string): Promise<void> {
  if (path === ':memory:') {
    return
  }
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    await removeTree(`${path}${suffix}`)
  }
}
