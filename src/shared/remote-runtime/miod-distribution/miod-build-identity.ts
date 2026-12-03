import { createHash } from 'node:crypto'
import { readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { MIOD_LAUNCHER_FILENAME, MIOD_SERVER_ENTRY_FILENAME } from './miod-artifacts'

export const MIOD_BUILD_HASH_LENGTH = 16

/** The launcher embeds its server digest, keeping the hash older clients calculate. */
export function hashMiodLauncher(entryPath: string): string {
  const entry = realpathSync(entryPath)
  const launcher =
    basename(entry) === MIOD_SERVER_ENTRY_FILENAME
      ? join(dirname(entry), MIOD_LAUNCHER_FILENAME)
      : entry
  return createHash('sha256')
    .update(readFileSync(launcher))
    .digest('hex')
    .slice(0, MIOD_BUILD_HASH_LENGTH)
}
