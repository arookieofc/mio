// The system-default Codex auth.json on disk: reads tolerant of absence, atomic owner-only
// writes, and the pre-mirroring snapshot that lets a runtime home undo its sync.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { isDefinitiveAbsence } from '../../../../shared/errors/definitive-filesystem-absence'
import {
  writeFileAtomically,
  writeFileAtomicallyIfUnchanged
} from '../../../filesystem/atomic-file-publication'
import type { CodexSystemDefaultSnapshot } from '../runtime-home-service-types'

/** utf-8 contents, or null when the file definitively does not exist. */
export function readOptionalUtf8FileSync(filePath: string): string | null {
  try {
    return readFileSync(filePath, 'utf-8')
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return null
    }
    throw error
  }
}

/** The system auth as it was before a runtime home mirrored it; `force` replaces an older snapshot. */
export function captureSystemDefaultSnapshotFile(
  snapshotPath: string,
  runtimeAuthPath: string,
  options: { force: boolean }
): void {
  if (!options.force && existsSync(snapshotPath)) {
    return
  }
  const snapshot: CodexSystemDefaultSnapshot = {
    authJson: readOptionalUtf8FileSync(runtimeAuthPath)
  }
  writeFileAtomically(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`, { mode: 0o600 })
}

/** Atomic owner-only write of the system auth; with `expectedContents`, no-op false on a race. */
export function writeSystemDefaultAuthFile(
  systemDefaultAuthPath: string,
  contents: string,
  options: { expectedContents: string | null } | undefined,
  ensureOwnerOnlyMode: (path: string) => void
): boolean {
  mkdirSync(dirname(systemDefaultAuthPath), { recursive: true })
  if (!options) {
    writeFileAtomically(systemDefaultAuthPath, contents, { mode: 0o600 })
  } else if (
    !writeFileAtomicallyIfUnchanged(systemDefaultAuthPath, options.expectedContents, contents, {
      mode: 0o600,
      credential: true
    })
  ) {
    return false
  }
  ensureOwnerOnlyMode(systemDefaultAuthPath)
  return true
}
