/** Retry live fences later, clear abandoned bare fences, and require recovery for interrupted journaled state. */
import {
  miodActivationFenceExists,
  withStaleMiodActivationRecoveryLock,
  type MiodActivationLockOptions
} from './miod-activation-lock'
import { readMiodActivationTransaction } from './miod-activation-transaction-store'
import { miodActivationFenceLockDir } from './miod-activation-transaction'
import { isRelayInstallLockStale } from '../install/remote-install-lock'
import { findExitedOwnLockToken } from './miod-exited-own-lock'
import { miodRemoteBaseDir } from '../install/miod-remote-windows-node'

export const MIOD_ACTIVATION_FENCE_BUSY_CODE = 'miod_activation_fence_busy'
const MIOD_ACTIVATION_RECOVERY_REQUIRED_CODE = 'miod_activation_recovery_required'

type MiodActivationFenceRefusal = {
  code: string
  reason: string
  /** Bare stale fence cleared; the caller may retry immediately. */
  cleared?: true
}

export async function miodActivationFenceRefusal(
  options: MiodActivationLockOptions,
  attempt: string
): Promise<MiodActivationFenceRefusal> {
  const lockDir = miodActivationFenceLockDir(options.host, options.remoteHome)
  const journal = (await readMiodActivationTransaction(options).catch(() => null)) !== null
  const baseDir = miodRemoteBaseDir(options.host, options.remoteHome)
  const stale =
    (await findExitedOwnLockToken(options, lockDir, { baseDir, guardsStateMutation: true })) !==
      null || (await isRelayInstallLockStale(options.conn, lockDir, options.host))
  if (stale && !journal && (await clearAbandonedFence(options))) {
    return {
      code: MIOD_ACTIVATION_FENCE_BUSY_CODE,
      reason: `An abandoned fence held this host and was cleared; the ${attempt} is retried.`,
      cleared: true
    }
  }
  const stuck = stale || (journal && !(await miodActivationFenceExists(options).catch(() => true)))
  return stuck
    ? {
        code: MIOD_ACTIVATION_RECOVERY_REQUIRED_CODE,
        reason: `An interrupted update or stop holds this host, so the ${attempt} did not start. Recover it first.`
      }
    : {
        code: MIOD_ACTIVATION_FENCE_BUSY_CODE,
        reason: `Another run is changing this host’s Mio server, so the ${attempt} did not start. It is retried on a later connect.`
      }
}

/** Drop a stale fence only after rechecking under takeover that no journal appeared. */
async function clearAbandonedFence(options: MiodActivationLockOptions): Promise<boolean> {
  try {
    return await withStaleMiodActivationRecoveryLock(options, async (lock) => {
      if (await readMiodActivationTransaction(options)) {
        lock.retain()
        return false
      }
      return true
    })
  } catch {
    // Failed takeover leaves the fence intact for normal refusal classification.
    return false
  }
}
