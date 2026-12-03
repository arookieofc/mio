/** Adopt serving unrecorded miod under the activation fence only when lock, readiness and installed build identify the same process. Never kill it without census; launching another loses the instance lock. Normal update admission handles version changes. */
import { MIOD_LOCK_FILE_NAME } from '../../miod/instance-lock/miod-instance-lock'
import {
  parseMiodInstanceLockRecord,
  type MiodLockRecord
} from '../../miod/instance-lock/miod-instance-lock-record'
import { compareMiodProcessIdentity } from '../../miod/instance-lock/miod-process-start-time'
import type { MiodActivationRecord } from '../../managed-server/activation/miod-activation-record'
import {
  readMiodActivationRecord,
  writeMiodActivationRecord
} from '../../managed-server/activation/miod-activation-record-store'
import { evaluateMiodActivation } from '../../managed-server/activation/miod-activation-gate'
import { withMiodActivationLock } from '../../managed-server/activation/miod-activation-lock'
import { sameMiodActivationRecord } from '../../managed-server/activation/miod-activation-transaction'
import { readMiodActivationTransaction } from '../../managed-server/activation/miod-activation-transaction-store'
import { readRemoteMiodManagedStopTarget } from '../../managed-server/lifecycle/miod-managed-remote-stop'
import {
  miodSlotDir,
  resolveMiodSlotIdentity,
  type MiodSlotOptions
} from '../../managed-server/activation/miod-recovery-slot'
import { MIOD_PID_FILENAME } from '../../managed-server/install/miod-remote-host-support'
import {
  parseMiodReadinessWaitOutput,
  readMiodReadinessNowCommand
} from '../../managed-server/install/miod-remote-readiness-wait'
import { readBoundedMiodRemoteRecord } from '../../managed-server/install/miod-remote-record-file'
import { execMiodRemote } from '../../managed-server/install/miod-remote-runtime-control'
import {
  MIOD_INSTALL_MODEL,
  remoteInstallDirName,
  remoteInstallVersionDirRegex
} from '../../managed-server/install/remote-install-model'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { joinRemotePath } from '../../ssh/remote-host/ssh-remote-platform'
import {
  readWslGuestIdentity,
  wslGuestMiodIncarnation,
  type WslGuestIdentity
} from '../execution/wsl-guest-process-identity'
import type { WslMiodInstanceLockRead } from './wsl-miod-connect-state-snapshot'

const LOCK_RECORD_MAX_BYTES = 64 * 1024
const UNRECORDED_MIOD_CODE = 'wsl_miod_unrecorded_instance_unverifiable'

export type WslMiodAdoption =
  | { outcome: 'none' }
  | { outcome: 'adopted'; version: string; pid: number; record: MiodActivationRecord }

export class WslMiodUnrecordedInstanceError extends Error {
  readonly code = UNRECORDED_MIOD_CODE
  constructor(message: string) {
    super(message)
    this.name = 'WslMiodUnrecordedInstanceError'
  }
}

type LockHolder = { pid: number; version: string }

async function readLiveLockHolder(
  slot: MiodSlotOptions,
  preRead?: WslMiodInstanceLockRead
): Promise<LockHolder | null> {
  const lockPath = joinRemotePath(slot.host, slot.userDataDir, MIOD_LOCK_FILE_NAME)
  const read = preRead ?? (await readBoundedMiodRemoteRecord(slot, lockPath, LOCK_RECORD_MAX_BYTES))
  const lock = read.state === 'present' ? parseMiodInstanceLockRecord(read.raw) : null
  // Desktop-role or malformed locks identify no miod to adopt.
  if (!lock || lock.role === 'desktop') {
    return null
  }
  // Adopt only proven-live holders; otherwise let the host's instance lock arbitrate launch.
  // The snapshot's identity counts only if it was read for this same pid.
  const known =
    preRead?.state === 'present' && preRead.holder?.pid === lock.pid ? preRead.holder.guest : null
  return (await lockHolderLiveness(slot, lock, known)) === 'live'
    ? { pid: lock.pid, version: lock.version }
    : null
}

type LockHolderLiveness = 'live' | 'unverifiable' | 'exited'

/** A PID is no identity after a distro restart reuses it: the lock's boot id and start ticks are. */
async function lockHolderLiveness(
  slot: MiodSlotOptions,
  lock: MiodLockRecord,
  known: WslGuestIdentity | null = null
): Promise<LockHolderLiveness> {
  const guest = known ?? (await readWslGuestIdentity(slot.conn, lock.pid))
  if (!guest) {
    return 'unverifiable'
  }
  const incarnation = wslGuestMiodIncarnation(guest)
  // The guest answered, and no process has that PID.
  if (!incarnation) {
    return 'exited'
  }
  // Compare boot IDs case-insensitively because readers normalize them.
  const recorded = lock.bootId ? { ...lock, bootId: lock.bootId.toLowerCase() } : lock
  const verdict = compareMiodProcessIdentity(lock.pid, recorded, {
    incarnation: () => incarnation,
    // Ignore wall-clock starts: guest clocks jump after host sleep.
    startedAtMs: () => null,
    platform: 'linux'
  })
  return verdict === 'matches' ? 'live' : verdict === 'differs' ? 'exited' : 'unverifiable'
}

async function readSlotPid(slot: MiodSlotOptions, version: string): Promise<number | null> {
  const pidFile = joinRemotePath(slot.host, miodSlotDir(slot, version), MIOD_PID_FILENAME)
  const raw = await execMiodRemote(slot, `cat ${quotePosixShell(pidFile)} 2>/dev/null || true`)
  const pid = Number.parseInt(raw.trim(), 10)
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null
}

/** The holder's slot must publish readiness for this pid, from the build installed there. */
async function proveHolderServesItsSlot(slot: MiodSlotOptions, holder: LockHolder): Promise<void> {
  const label = `An miod (pid ${holder.pid}, ${holder.version}) is running in this distro but is not the recorded one`
  const dirName = remoteInstallDirName(MIOD_INSTALL_MODEL, holder.version)
  if (!remoteInstallVersionDirRegex(MIOD_INSTALL_MODEL).test(dirName)) {
    throw new WslMiodUnrecordedInstanceError(`${label}, and its version is not a slot name.`)
  }
  const target = await readRemoteMiodManagedStopTarget(slot, holder.version)
  if (target.state !== 'ready' || target.context.instance.pid !== holder.pid) {
    throw new WslMiodUnrecordedInstanceError(
      `${label}, and it cannot be identified: ${target.state === 'refused' ? target.reason : 'its readiness names another process.'}`
    )
  }
  const identity = await resolveMiodSlotIdentity(slot, holder.version)
  const readiness = parseMiodReadinessWaitOutput(
    slot.host,
    await execMiodRemote(slot, readMiodReadinessNowCommand(slot.host, identity.remoteDir))
  )
  const verdict = evaluateMiodActivation(readiness.state === 'ready' ? readiness.readiness : null, {
    buildHash: identity.buildHash,
    fullVersion: identity.version
  })
  if (verdict.decision === 'reject') {
    throw new WslMiodUnrecordedInstanceError(`${label}, and ${verdict.reason}`)
  }
}

function adoptedRecord(
  record: MiodActivationRecord,
  version: string,
  now: Date
): MiodActivationRecord {
  if (record.active === version) {
    return record
  }
  const { activeAppVersion, previousAppVersion: _previousAppVersion, ...rest } = record
  return {
    ...rest,
    active: version,
    previous: record.active ?? record.previous,
    ...(record.active && activeAppVersion ? { previousAppVersion: activeAppVersion } : {}),
    activatedAt: now.toISOString(),
    // Prelaunch snapshot belongs to another activation; rollback must not restore it.
    snapshot: null
  }
}

/** Adopt lock owners missing from record/pid file only with proof; otherwise refuse rather than launch into an occupied instance lock. */
export async function adoptUnrecordedWslMiod(
  slot: MiodSlotOptions,
  record: MiodActivationRecord,
  now: () => Date = () => new Date(),
  /** This connect's snapshot of the lock; the fenced re-check below always reads the host. */
  preReadLock?: WslMiodInstanceLockRead
): Promise<WslMiodAdoption> {
  const holder = await readLiveLockHolder(slot, preReadLock)
  if (!holder) {
    return { outcome: 'none' }
  }
  if (
    record.active === holder.version &&
    (await readSlotPid(slot, holder.version)) === holder.pid
  ) {
    return { outcome: 'none' }
  }
  await proveHolderServesItsSlot(slot, holder)
  return withMiodActivationLock(
    slot,
    async () => {
      const current = await readMiodActivationRecord(slot)
      if (!sameMiodActivationRecord(current, record)) {
        throw new WslMiodUnrecordedInstanceError(
          'The activation record changed while an unrecorded miod was being adopted. Retry.'
        )
      }
      if (await readMiodActivationTransaction(slot)) {
        throw new WslMiodUnrecordedInstanceError(
          'An interrupted activation is pending, so an unrecorded miod cannot be adopted yet.'
        )
      }
      const again = await readLiveLockHolder(slot)
      if (again?.pid !== holder.pid || again.version !== holder.version) {
        throw new WslMiodUnrecordedInstanceError(
          'The unrecorded miod changed while it was being adopted. Retry.'
        )
      }
      const pidFile = joinRemotePath(
        slot.host,
        miodSlotDir(slot, holder.version),
        MIOD_PID_FILENAME
      )
      await execMiodRemote(
        slot,
        `(umask 077 && printf '%s\\n' ${String(holder.pid)} > ${quotePosixShell(pidFile)})`
      )
      const next = adoptedRecord(current, holder.version, now())
      if (next !== current) {
        await writeMiodActivationRecord(slot, next)
      }
      return {
        outcome: 'adopted' as const,
        version: holder.version,
        pid: holder.pid,
        record: next
      }
    },
    () => {
      throw new WslMiodUnrecordedInstanceError(
        'Another Mio is changing this distro’s server, so an unrecorded miod cannot be adopted now.'
      )
    }
  )
}
