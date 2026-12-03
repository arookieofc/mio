import { randomUUID } from 'node:crypto'
import { MIOD_NODE_RUNTIME_IDENTITY } from '../../../shared/remote-runtime/miod-distribution/miod-node-runtime-identity'
import { MIOD_NODE_RUNTIME_MARKER_FILENAME } from '../../../shared/remote-runtime/miod-distribution/miod-artifacts'
import {
  MIOD_PROFILE_PREFLIGHT_FLAG,
  MIOD_PROFILE_PREFLIGHT_TIMEOUT_MS,
  parseMiodProfilePreflight,
  type MiodProfilePreflightResponse
} from '../../../shared/remote-runtime/miod-distribution/miod-profile-preflight'
import { assertPosixMiodHost } from './miod-remote-host-support'
import {
  miodWindowsNodeCommandLine,
  miodWindowsSlotOpCommand,
  readMiodWindowsEncodedAnswer
} from './miod-remote-windows-node'
import { readWindowsMiodSlotEntry } from './miod-remote-launch-windows'
import { MIOD_WINDOWS_RUNTIME_MARKER } from '../host-state/miod-windows-host-script'
import { miodNodeSlotRuntimeCommand, selectMiodSlotEntryCommand } from './miod-remote-runtime'
import { execCommand, isSshCommandExitError } from '../../ssh/remote-exec/remote-exec-command'
import { SYSTEM_SSH_TRANSPORT_EXIT_CODE } from '../../ssh/system-transport/system-ssh-operation-lifecycle'
import { errorMessage } from '../../../shared/errors/error-message'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import {
  isWindowsRemoteHost,
  joinRemotePath,
  type RemoteHostPlatform
} from '../../ssh/remote-host/ssh-remote-platform'
import type { MiodHostTransport } from './miod-host-transport'

/** The preflight timed out or lost its channel before the host answered, so it proves nothing about the host. */
export class MiodPreflightUnansweredError extends Error {
  constructor(cause: unknown) {
    super(errorMessage(cause), { cause })
    this.name = 'MiodPreflightUnansweredError'
  }
}

export function miodProfilePreflightCommand(
  host: RemoteHostPlatform,
  directory: string,
  nonce: string,
  probeDaemonsUnder?: string
): string {
  assertPosixMiodHost(host)
  // New candidates always use pinned Node; host Node fallback could mask an incomplete slot.
  const marker = quotePosixShell(joinRemotePath(host, directory, MIOD_NODE_RUNTIME_MARKER_FILENAME))
  const launch = [
    'MIO_BACKGROUND_LAUNCH=1',
    '"$miod_runtime"',
    '"$miod_entry"',
    MIOD_PROFILE_PREFLIGHT_FLAG,
    quotePosixShell(nonce),
    ...(probeDaemonsUnder === undefined ? [] : [quotePosixShell(probeDaemonsUnder)])
  ].join(' ')
  return `[ -e ${marker} ] || exit 78; ${miodNodeSlotRuntimeCommand(host, directory)}${selectMiodSlotEntryCommand(host, directory)}; ${launch}`
}

/** Qualify the candidate; given the served data root, it also names the daemon generations alive there. */
export async function preflightInstalledMiod(options: {
  conn: MiodHostTransport
  host: RemoteHostPlatform
  remoteInstallDir: string
  probeDaemonsUnder?: string
  fullVersion: string
  signal?: AbortSignal
}): Promise<MiodProfilePreflightResponse> {
  const nonce = randomUUID()
  const command = isWindowsRemoteHost(options.host)
    ? await windowsMiodProfilePreflightCommand(options, nonce)
    : miodProfilePreflightCommand(
        options.host,
        options.remoteInstallDir,
        nonce,
        options.probeDaemonsUnder
      )
  const output = await execPreflightCommand(options.conn, command, {
    signal: options.signal,
    timeoutMs: MIOD_PROFILE_PREFLIGHT_TIMEOUT_MS,
    wrapCommand: !isWindowsRemoteHost(options.host)
  })
  return parseMiodProfilePreflight(output, nonce, MIOD_NODE_RUNTIME_IDENTITY, options.fullVersion)
}

async function execPreflightCommand(
  conn: MiodHostTransport,
  command: string,
  options: NonNullable<Parameters<typeof execCommand>[2]>
): Promise<string> {
  const systemSsh = conn.usesSystemSshTransport?.() === true
  try {
    return await execCommand(conn, command, options)
  } catch (error) {
    // Only the remote command's own exit is the host's answer; OpenSSH exits 255 for itself.
    const hostExited =
      isSshCommandExitError(error) &&
      !(systemSsh && error.exitCode === SYSTEM_SSH_TRANSPORT_EXIT_CODE)
    if (hostExited || options.signal?.aborted) {
      throw error
    }
    throw new MiodPreflightUnansweredError(error)
  }
}

// Windows uses plain argv; miod opens no window and needs no background-launch environment.
async function windowsMiodProfilePreflightCommand(
  options: {
    conn: MiodHostTransport
    host: RemoteHostPlatform
    remoteInstallDir: string
    probeDaemonsUnder?: string
    signal?: AbortSignal
  },
  nonce: string
): Promise<string> {
  const { host, remoteInstallDir } = options
  const slotAnswer = await execPreflightCommand(
    options.conn,
    miodWindowsSlotOpCommand(host, remoteInstallDir, 'slot-runtime', [remoteInstallDir]),
    { signal: options.signal, wrapCommand: false }
  )
  const runtime = readMiodWindowsEncodedAnswer(slotAnswer, MIOD_WINDOWS_RUNTIME_MARKER)
  if (!runtime) {
    throw new Error('The Windows host did not name the runtime this miod slot needs.')
  }
  return miodWindowsNodeCommandLine(runtime, [
    readWindowsMiodSlotEntry(slotAnswer, host, remoteInstallDir),
    MIOD_PROFILE_PREFLIGHT_FLAG,
    nonce,
    ...(options.probeDaemonsUnder === undefined ? [] : [options.probeDaemonsUnder])
  ])
}
