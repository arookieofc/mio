import type { WslMappedDrive } from '../../../../shared/wsl-move/wsl-mapped-drive-paths'
import type { WslMoveRequest } from '../../../../shared/wsl-move/wsl-move-driver-types'
import type { WslMoveDriverDeps } from '../execution/wsl-move-driver-ports'
import type { WslMoveRestoreHintPane } from './wsl-move-restore-hints'

export type WslMoveSleptBuffer = { path: string; sha256: string; byteLength: number }

export type WslMoveSleptScrollback = {
  /** Each pane's `terminal-history` document, keyed by pane key. */
  buffers: ReadonlyMap<string, WslMoveSleptBuffer>
  /** User-facing: panes whose latest history can't be read. The move refuses rather than drop it. */
  problems: readonly string[]
  /** Removes the spooled files; the move calls it whatever its outcome. */
  dispose: () => void
}

export function emptyWslMoveSleptScrollback(): WslMoveSleptScrollback {
  return { buffers: new Map(), problems: [], dispose: () => {} }
}

/** Never throws: an unreadable reader is a problem the move reports, not a crash. */
export async function readSleptScrollback(
  deps: Pick<WslMoveDriverDeps, 'sleptScrollback'>,
  panes: readonly WslMoveRestoreHintPane[],
  distro: string,
  migrationId: string,
  workspaceIds: readonly string[],
  reported: readonly WslMoveRestoreHintPane[] = [],
  mappedDrives: readonly WslMappedDrive[] = []
): Promise<WslMoveSleptScrollback> {
  if (!deps.sleptScrollback) {
    return emptyWslMoveSleptScrollback()
  }
  return deps
    .sleptScrollback(panes, distro, migrationId, workspaceIds, reported, mappedDrives)
    .catch((error: unknown) => {
      console.warn('[wsl-move] Slept terminal history unreadable:', error)
      return {
        ...emptyWslMoveSleptScrollback(),
        problems: ['saved terminal history Mio could not read']
      }
    })
}

/** For the preview: what a start would refuse for panes slept already, said before the user starts. */
export async function unreadableSleptHistory(
  deps: Pick<WslMoveDriverDeps, 'sleptScrollback'>,
  request: Pick<WslMoveRequest, 'distro' | 'sleptPanes'>,
  migrationId: string,
  workspaceIds: readonly string[]
): Promise<string[]> {
  const slept = await readSleptScrollback(
    deps,
    [],
    request.distro,
    migrationId,
    workspaceIds,
    request.sleptPanes
  )
  slept.dispose()
  return [...slept.problems]
}
