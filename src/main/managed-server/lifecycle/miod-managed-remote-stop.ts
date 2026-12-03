// Readiness and instance-lock records must agree before the slot's own build requests a stop.
import { randomUUID } from 'node:crypto'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { selectMiodSlotRuntimeCommand } from '../install/miod-remote-runtime'
import {
  parseMiodReadinessWaitOutput,
  readMiodReadinessNowCommand
} from '../install/miod-remote-readiness-wait'
import { execMiodRemote } from '../install/miod-remote-runtime-control'
import { readBoundedMiodRemoteRecord } from '../install/miod-remote-record-file'
import { miodSlotDir, type MiodSlotOptions } from '../activation/miod-recovery-slot'
import { isWindowsRemoteHost, joinRemotePath } from '../../ssh/remote-host/ssh-remote-platform'
import { isUnconfirmedSshCommandTermination } from '../../ssh/remote-exec/remote-exec-command'
import {
  miodWindowsNodeCommandLine,
  miodWindowsSlotOpCommand,
  readMiodWindowsEncodedAnswer
} from '../install/miod-remote-windows-node'
import { MIOD_WINDOWS_RUNTIME_MARKER } from '../host-state/miod-windows-host-script'
import { MIOD_LOCK_FILE_NAME } from '../../miod/instance-lock/miod-instance-lock'
import { parseMiodInstanceLockRecord } from '../../miod/instance-lock/miod-instance-lock-record'
import {
  MIOD_CANCEL_MANAGED_STOP_FLAG,
  MIOD_COMPLETE_MANAGED_STOP_FLAG,
  MIOD_MANAGED_STOP_REQUEST_FILE_FLAG,
  MIOD_STOP_REQUESTS_CAPABILITY,
  MiodManagedStopCancellationSchema,
  MiodManagedStopCompletionSchema,
  type MiodManagedStopCancellation,
  type MiodManagedStopCompletion,
  type MiodManagedStopContext,
  type MiodManagedStopRequest
} from '../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'

const LOCK_RECORD_MAX_BYTES = 64 * 1024

export type MiodManagedStopTarget =
  | { state: 'ready'; context: MiodManagedStopContext }
  | { state: 'refused'; verdict: 'unverifiable'; code: string; reason: string }

function refused(code: string, reason: string): MiodManagedStopTarget {
  return { state: 'refused', verdict: 'unverifiable', code, reason }
}

export async function readRemoteMiodManagedStopTarget(
  options: MiodSlotOptions,
  version: string
): Promise<MiodManagedStopTarget> {
  const slotDir = miodSlotDir(options, version)
  const readiness = parseMiodReadinessWaitOutput(
    options.host,
    await execMiodRemote(options, readMiodReadinessNowCommand(options.host, slotDir))
  )
  if (readiness.state !== 'ready' || !readiness.readiness.health) {
    return refused(
      'miod_managed_stop_readiness_unverifiable',
      `miod ${version} has no readable readiness record, so the running instance is unknown.`
    )
  }
  const { health, runtimeId } = readiness.readiness
  if (health.stopRequests !== MIOD_STOP_REQUESTS_CAPABILITY) {
    return refused(
      'miod_managed_stop_unsupported',
      `miod ${version} predates managed stop requests; it can only be stopped by signal.`
    )
  }
  const lockPath = joinRemotePath(options.host, options.userDataDir, MIOD_LOCK_FILE_NAME)
  const lockRead = await readBoundedMiodRemoteRecord(options, lockPath, LOCK_RECORD_MAX_BYTES)
  const lock = lockRead.state === 'present' ? parseMiodInstanceLockRecord(lockRead.raw) : null
  if (!lock || lock.pid !== health.pid || !runtimeId) {
    return refused(
      'miod_managed_stop_instance_unverifiable',
      `The instance lock does not name the miod ${version} that published readiness.`
    )
  }
  return {
    state: 'ready',
    context: {
      version,
      runtimeId,
      instance: {
        pid: lock.pid,
        startedAtMs: lock.startedAtMs,
        // Newer slots use boot/start ticks to avoid wall-clock drift; older readers drop them.
        ...(lock.linuxStartTicks && lock.bootId
          ? { linuxStartTicks: lock.linuxStartTicks, bootId: lock.bootId }
          : {}),
        nonce: lock.nonce,
        lockPath
      }
    }
  }
}

export async function completeRemoteMiodManagedStop(
  options: MiodSlotOptions,
  request: MiodManagedStopRequest
): Promise<MiodManagedStopCompletion> {
  return MiodManagedStopCompletionSchema.parse(
    await runSlotCommand(options, request, MIOD_COMPLETE_MANAGED_STOP_FLAG)
  )
}

export async function cancelRemoteMiodManagedStop(
  options: MiodSlotOptions,
  request: MiodManagedStopRequest
): Promise<MiodManagedStopCancellation> {
  return MiodManagedStopCancellationSchema.parse(
    await runSlotCommand(options, request, MIOD_CANCEL_MANAGED_STOP_FLAG)
  )
}

// The slot's own build owns its stop-request format.
async function runSlotCommand(
  options: MiodSlotOptions,
  request: MiodManagedStopRequest,
  flag: string
): Promise<unknown> {
  const slotDir = miodSlotDir(options, request.version)
  const entry = joinRemotePath(options.host, slotDir, 'miod.js')
  const output = isWindowsRemoteHost(options.host)
    ? await runWindowsSlotCommand(options, slotDir, entry, request, flag)
    : await execMiodRemote(
        options,
        `${selectMiodSlotRuntimeCommand(options.host, slotDir, options.nodePath)} && ` +
          `"$miod_runtime" ${quotePosixShell(entry)} ${flag} ${quotePosixShell(JSON.stringify(request))}`
      )
  const line = output
    .trim()
    .split('\n')
    .findLast((candidate) => candidate.trim().startsWith('{'))
  if (!line) {
    throw new Error('miod managed stop command returned no verifiable answer')
  }
  const parsed: unknown = JSON.parse(line)
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('miod managed stop command returned no verifiable answer')
  }
  if (!('transactionId' in parsed) || parsed.transactionId !== request.transactionId) {
    throw new Error('miod managed stop command answered another transaction')
  }
  return parsed
}

// Stage JSON on Windows to avoid two command-line quoting layers.
async function runWindowsSlotCommand(
  options: MiodSlotOptions,
  slotDir: string,
  entry: string,
  request: MiodManagedStopRequest,
  flag: string
): Promise<string> {
  const runtime = readMiodWindowsEncodedAnswer(
    await execMiodRemote(
      options,
      miodWindowsSlotOpCommand(options.host, slotDir, 'slot-runtime', [slotDir])
    ),
    MIOD_WINDOWS_RUNTIME_MARKER
  )
  if (!runtime) {
    throw new Error('The Windows host did not name the runtime this miod slot needs.')
  }
  const staged = joinRemotePath(options.host, slotDir, `.miod-stop-command-${randomUUID()}.json`)
  let removeStaged = true
  try {
    await options.conn.writeFile(staged, JSON.stringify(request), {
      hostPlatform: options.host,
      signal: options.signal
    })
    return await execMiodRemote(
      options,
      miodWindowsNodeCommandLine(runtime, [
        entry,
        flag,
        MIOD_MANAGED_STOP_REQUEST_FILE_FLAG,
        staged
      ])
    )
  } catch (error) {
    // Unconfirmed commands may still be reading the staged request.
    removeStaged = !isUnconfirmedSshCommandTermination(error)
    throw error
  } finally {
    if (removeStaged) {
      await execMiodRemote(
        options,
        miodWindowsSlotOpCommand(options.host, slotDir, 'remove-file', [staged])
      ).catch(() => {})
    }
  }
}
