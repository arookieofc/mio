import { isSafeOwnedDirectory } from '../../shared/secure-storage/owned-private-directory'

import { lstat, mkdir } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import '../../shared/file-write/windows-transient-lock-removal'
import '../../shared/open-directory'

/** Per-user, so one account cannot hand another a root it controls in a shared temp dir. */
export function getOwnedTempStagingRoot(tempRoot: string, rootName: string): string {
  const uidSuffix = typeof process.getuid === 'function' ? `-${process.getuid()}` : ''
  return join(tempRoot, `${rootName}${uidSuffix}`)
}

/** Create the root if needed; false when what is there is not a private directory we own. */
export async function ensureOwnedTempStagingRoot(stagingRoot: string): Promise<boolean> {
  await mkdir(stagingRoot, { recursive: true, mode: 0o700 })
  return isSafeOwnedDirectory(await lstat(stagingRoot))
}

export function isDirectChild(parent: string, candidate: string): boolean {
  return dirname(resolve(candidate)) === resolve(parent)
}
