// Request shutdown without signaling; only kernel identity, owner change or PID absence proves exit.
import { setTimeout as delay } from 'node:timers/promises'
import { writeDurableSecureJsonFile } from '../../../../shared/secure-storage/secure-file'
import {
  MiodManagedStopRequestSchema,
  miodManagedStopRequestKey,
  type MiodManagedStopInstance,
  type MiodManagedStopRequest,
  type MiodManagedStopVerdict
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'
import {
  compareMiodProcessIdentity,
  recordedMiodProcessIncarnation,
  type MiodProcessIdentityReaders,
  type MiodRecordedIdentity
} from '../../instance-lock/miod-process-start-time'
import { getPsProcessIdentityAsync } from '../../../daemon/endpoint/identity/daemon-process-identity-query'
import {
  hasErrorCode,
  inspectProcessSignal
} from '../../../daemon/endpoint/identity/daemon-process-inspection'
import { persistMiodCompletedStopReceipt } from './miod-completed-stop-receipt'
import { readMiodManagedStopDecision } from './miod-managed-stop-decision'
import { withdrawMiodManagedStopRequest } from './miod-managed-stop-cancellation'
import {
  miodInstanceLockNames,
  miodManagedStopRequestPath,
  readMiodInstanceLockNaming,
  readMiodManagedStopRequest
} from './miod-managed-stop-request'
import {
  MIOD_STOP_COMPLETION_POLL_ATTEMPTS,
  MIOD_STOP_COMPLETION_POLL_MS
} from './miod-stop-deadlines'

type MiodProcessProbe = (pid: number) => 'alive' | 'missing' | 'unverifiable'

export type MiodManagedStopCompletionOptions = MiodProcessIdentityReaders & {
  probeProcess?: MiodProcessProbe
  sleep?: () => Promise<void>
  attempts?: number
  now?: () => Date
}

function defaultProbe(pid: number): ReturnType<MiodProcessProbe> {
  const signal = inspectProcessSignal(pid)
  // EPERM proves some process holds the PID; it cannot prove ours exited.
  return signal === 'occupied' ? 'alive' : signal === 'missing' ? 'missing' : 'unverifiable'
}

async function observeInstance(
  instance: MiodManagedStopInstance,
  recorded: MiodRecordedIdentity,
  options: MiodManagedStopCompletionOptions
): Promise<MiodManagedStopVerdict> {
  const probe = (options.probeProcess ?? defaultProbe)(instance.pid)
  if (probe !== 'alive') {
    return probe === 'missing' ? 'exited' : 'unverifiable'
  }
  // macOS reads start time by forking setuid ps: run it async so polls never block this loop.
  // Linux procfs, Windows kernel reads and recorded incarnations stay with the sync readers.
  const startedAtMs =
    process.platform !== 'darwin' || options.startedAtMs || recordedMiodProcessIncarnation(recorded)
      ? undefined
      : ((await getPsProcessIdentityAsync(instance.pid))?.startedAtMs ?? null)
  // Wall-clock drift alone cannot prove PID reuse.
  const identity = compareMiodProcessIdentity(
    instance.pid,
    recorded,
    startedAtMs === undefined ? options : { ...options, startedAtMs: () => startedAtMs }
  )
  return identity === 'differs' ? 'exited' : identity === 'unproven' ? 'unverifiable' : 'live'
}

/** Recover incarnation data from the lock for older clients that omit it. */
function recordedIdentity(instance: MiodManagedStopInstance): MiodRecordedIdentity {
  if (recordedMiodProcessIncarnation(instance)) {
    return instance
  }
  let record: MiodRecordedIdentity | null = null
  try {
    record = readMiodInstanceLockNaming(instance)
  } catch {
    return instance
  }
  if (!record) {
    return instance
  }
  return { ...instance, ...recordedMiodProcessIncarnation(record), identity: record.identity }
}

export async function completeMiodManagedStop(
  input: MiodManagedStopRequest,
  options: MiodManagedStopCompletionOptions = {}
): Promise<MiodManagedStopVerdict> {
  const request = MiodManagedStopRequestSchema.parse(input)
  const attempts = options.attempts ?? MIOD_STOP_COMPLETION_POLL_ATTEMPTS
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts > 240) {
    throw new Error('miod_managed_stop_invalid_attempts')
  }
  const completed = (): 'exited' => {
    persistMiodCompletedStopReceipt(request, (options.now ?? (() => new Date()))())
    return 'exited'
  }
  const recorded = recordedIdentity(request.instance)
  let verdict = await observeInstance(request.instance, recorded, options)
  if (verdict !== 'live') {
    return verdict === 'exited' ? completed() : verdict
  }
  if (!lockStillNamesInstance(request.instance)) {
    // A live process that relinquished its lock is no longer ours to address.
    return 'unverifiable'
  }
  if (readMiodManagedStopDecision(request) === 'canceled') {
    return 'live'
  }
  const requestPath = miodManagedStopRequestPath(request.instance)
  if (!existingRequestMatches(requestPath, request)) {
    return 'unverifiable'
  }
  if (!writeDurableSecureJsonFile(requestPath, request)) {
    throw new Error('miod_managed_stop_request_permissions_unconfirmed')
  }
  // A cancel between the first check and write had no request file to remove.
  if (readMiodManagedStopDecision(request) === 'canceled') {
    withdrawMiodManagedStopRequest(request)
    return 'live'
  }
  for (let attempt = 0; attempt < attempts; attempt++) {
    await (options.sleep ?? (() => delay(MIOD_STOP_COMPLETION_POLL_MS)))()
    verdict = await observeInstance(request.instance, recorded, options)
    if (verdict !== 'live') {
      return verdict === 'exited' ? completed() : verdict
    }
  }
  return 'live'
}

function lockStillNamesInstance(instance: MiodManagedStopInstance): boolean {
  try {
    return miodInstanceLockNames(instance)
  } catch {
    return false
  }
}

function existingRequestMatches(path: string, request: MiodManagedStopRequest): boolean {
  try {
    return (
      miodManagedStopRequestKey(readMiodManagedStopRequest(path)) ===
      miodManagedStopRequestKey(request)
    )
  } catch (error) {
    return hasErrorCode(error, 'ENOENT')
  }
}
