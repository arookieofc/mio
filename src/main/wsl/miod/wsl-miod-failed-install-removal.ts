/** A slot this connect uploaded whose candidate then failed its start check is deleted, so the next connect re-uploads it instead of relaunching the same broken bytes. */
import { readMiodActivationRecord } from '../../managed-server/activation/miod-activation-record-store'
import { miodGcPinnedDirNames } from '../../managed-server/activation/miod-activation-record'
import {
  probeMiodSlotReadiness,
  provenLiveDaemonVersion
} from '../../managed-server/lifecycle/miod-managed-version-gc'
import { withMiodActivationLock } from '../../managed-server/activation/miod-activation-lock'
import { removeRemoteInstallVersionDir } from '../../managed-server/install/remote-install-gc'
import {
  MIOD_INSTALL_MODEL,
  remoteInstallDirName
} from '../../managed-server/install/remote-install-model'
import { readMiodGcTransactionPins } from '../../managed-server/activation/miod-gc-transaction-pins'
import {
  miodSlotDir,
  type MiodSlotOptions
} from '../../managed-server/activation/miod-recovery-slot'
import type { MiodDeployResult } from '../../managed-server/install/miod-remote-deploy'
import { isWslMiodSlotInUse } from './wsl-miod-slot-process-probe'

export async function removeFailedFreshWslMiodInstall(
  slot: MiodSlotOptions,
  deployed: MiodDeployResult
): Promise<void> {
  if (
    deployed.outcome !== 'installed-not-activated' ||
    !deployed.startCheckFailed ||
    !deployed.freshlyInstalled
  ) {
    return
  }
  const version = deployed.fullVersion
  try {
    // Under the activation fence, so no activator can preflight or launch this slot meanwhile.
    const outcome = await withMiodActivationLock(
      slot,
      async () => {
        if (!(await mayRemove(slot, version))) {
          return 'pinned'
        }
        const removed = await removeRemoteInstallVersionDir(
          slot.conn,
          MIOD_INSTALL_MODEL,
          miodSlotDir(slot, version),
          slot.host,
          { isDirLive: (dir) => isWslMiodSlotInUse(slot, dir) }
        )
        return removed ? 'removed' : 'in-use'
      },
      () => 'fenced'
    )
    console.warn(
      outcome === 'removed'
        ? `[wsl-miod] Removed miod ${version}, which failed its start check after install.`
        : `[wsl-miod] Kept failed miod ${version} (${outcome}): it may still be in use.`
    )
  } catch (error) {
    // The connect already failed; a cleanup error must not replace its reason.
    console.warn(`[wsl-miod] Could not remove failed miod ${version}:`, error)
  }
}

/** The GC's pins: active, rollback target, the active daemon's build and any journaled slot. */
async function mayRemove(slot: MiodSlotOptions, version: string): Promise<boolean> {
  const dirName = remoteInstallDirName(MIOD_INSTALL_MODEL, version)
  const record = await readMiodActivationRecord(slot)
  // Nothing active serves terminals; a daemon the rejected candidate left here is caught by the process probe.
  const liveDaemonVersion = record.active
    ? provenLiveDaemonVersion(await probeMiodSlotReadiness(slot, record.active))
    : null
  if (liveDaemonVersion === undefined) {
    return false
  }
  if (miodGcPinnedDirNames(record, liveDaemonVersion).includes(dirName)) {
    return false
  }
  const transaction = await readMiodGcTransactionPins(slot, { callerHoldsFence: true })
  return transaction.state === 'pinned' && !transaction.dirNames.includes(dirName)
}
