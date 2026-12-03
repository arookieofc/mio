/** Check snapshot room before stopping a serving incumbent (#30491). */
import { miodRemoteBaseDir } from '../install/miod-remote-windows-node'
import { execMiodRemoteOr } from '../install/miod-remote-runtime-control'
import {
  MIOD_STATE_SNAPSHOT_DIR,
  type MiodActivationRecord
} from '../activation/miod-activation-record'
import {
  miodSnapshotShortfallKb,
  miodSnapshotShortfallMessage,
  miodSnapshotSpaceCommand,
  parseMiodSnapshotSpace
} from './miod-state-snapshot-space'
import { joinRemotePath } from '../../ssh/remote-host/ssh-remote-platform'
import { isUnconfirmedSshCommandTermination } from '../../ssh/remote-exec/remote-exec-command'
import type { MiodSlotOptions } from '../activation/miod-recovery-slot'

export const MIOD_SNAPSHOT_SPACE_INSUFFICIENT_CODE = 'miod_snapshot_space_insufficient'

export function miodSnapshotsRoot(options: Pick<MiodSlotOptions, 'host' | 'remoteHome'>): string {
  return joinRemotePath(
    options.host,
    miodRemoteBaseDir(options.host, options.remoteHome),
    MIOD_STATE_SNAPSHOT_DIR
  )
}

/** Unknown room proceeds to authoritative capture; return a refusal only for proven insufficient space. */
export async function miodSnapshotRoomRefusal(
  options: MiodSlotOptions,
  record: MiodActivationRecord,
  fullVersion: string
): Promise<string | null> {
  const baseDir = miodRemoteBaseDir(options.host, options.remoteHome)
  const command = miodSnapshotSpaceCommand(
    options.host,
    options.userDataDir,
    miodSnapshotsRoot(options),
    baseDir,
    record.snapshot ? [record.snapshot.dirName] : []
  )
  if (!command) {
    return null
  }
  const space = parseMiodSnapshotSpace(await measureRoom(options, command))
  const shortfall = miodSnapshotShortfallKb(space)
  return space && shortfall !== null
    ? miodSnapshotShortfallMessage(space, shortfall, {
        userDataDir: options.userDataDir,
        baseDir,
        fullVersion,
        active: record.active
      })
    : null
}

async function measureRoom(options: MiodSlotOptions, command: string): Promise<string> {
  try {
    return await execMiodRemoteOr(options, command)
  } catch (error) {
    // Unconfirmed read-only cleanup leaves room unknown; capture decides, unless caller cancelled.
    if (isUnconfirmedSshCommandTermination(error) && !options.signal?.aborted) {
      return ''
    }
    throw error
  }
}
