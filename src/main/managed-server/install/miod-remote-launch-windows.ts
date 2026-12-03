// Win32-OpenSSH kills session jobs; require native breakaway without WMI/PowerShell, then record PID plus creation time.
import {
  MIOD_WINDOWS_BREAKAWAY_CONTRACT,
  parseWindowsBreakawayLaunchReport,
  WINDOWS_BREAKAWAY_ENV_FLAG,
  WINDOWS_BREAKAWAY_LAUNCH_FLAG,
  WINDOWS_BREAKAWAY_PROCESS_FILE_FLAG,
  WINDOWS_BREAKAWAY_STDERR_FLAG,
  WINDOWS_BREAKAWAY_STDERR_KEEP_PREVIOUS_FLAG,
  WINDOWS_BREAKAWAY_STDOUT_FLAG
} from '../../../shared/remote-runtime/miod-lifecycle/windows-breakaway-launch'
import { joinRemotePath, type RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'
import {
  miodWindowsNodeCommandLine,
  miodWindowsSlotOpCommand,
  readMiodWindowsEncodedAnswer
} from './miod-remote-windows-node'
import {
  MIOD_WINDOWS_ENTRY_MARKER,
  MIOD_WINDOWS_RUNTIME_MARKER
} from '../host-state/miod-windows-host-script'
import {
  MIOD_LOG_FILENAME,
  MIOD_READINESS_FILENAME,
  MIOD_WINDOWS_PROCESS_FILENAME
} from './miod-remote-host-support'
import { miodManagedLaunchEnv, type MiodLaunchSpec } from './miod-remote-launch'
import { MIOD_WINDOWS_LAUNCH_REFUSED_CODE } from '../../miod/diagnostics/miod-host-unavailable'

export class MiodWindowsLaunchRefusedError extends Error {
  readonly code = MIOD_WINDOWS_LAUNCH_REFUSED_CODE
  constructor(reason: string) {
    super(
      `The Windows host refused to start miod outside the SSH session (${reason}). miod needs ` +
        'a job that allows breakaway and a slot with the process-tree launcher; it never falls ' +
        'back to WMI.'
    )
    this.name = 'MiodWindowsLaunchRefusedError'
  }
}

/** The launcher reported that it could not start miod. */
export class MiodWindowsLaunchFailedError extends Error {
  constructor(detail: string) {
    super(`miod's Windows launcher did not start the candidate: ${detail}.`)
    this.name = 'MiodWindowsLaunchFailedError'
  }
}

/** Resolve pinned slot runtime and remove stale instance-stop intent before launch. */
export function windowsMiodLaunchRuntimeCommand(host: RemoteHostPlatform, slotDir: string): string {
  return miodWindowsSlotOpCommand(host, slotDir, 'slot-runtime', [slotDir, 'clear-stop-request'])
}

export function readWindowsMiodSlotRuntime(output: string): string {
  const runtime = readMiodWindowsEncodedAnswer(output, MIOD_WINDOWS_RUNTIME_MARKER)
  if (!runtime) {
    throw new Error('The Windows host did not name the runtime this miod slot needs.')
  }
  return runtime
}

/** Older host scripts omit entry, implying the legacy single-file launcher. */
export function readWindowsMiodSlotEntry(
  output: string,
  host: RemoteHostPlatform,
  slotDir: string
): string {
  return (
    readMiodWindowsEncodedAnswer(output, MIOD_WINDOWS_ENTRY_MARKER) ??
    joinRemotePath(host, slotDir, 'miod.js')
  )
}

export function windowsMiodLaunchCommand(
  host: RemoteHostPlatform,
  spec: MiodLaunchSpec,
  slotRuntime: string,
  slotEntry = joinRemotePath(host, spec.remoteInstallDir, 'miod.js')
): string {
  const dir = spec.remoteInstallDir
  return miodWindowsNodeCommandLine(slotRuntime, [
    slotEntry,
    WINDOWS_BREAKAWAY_LAUNCH_FLAG,
    // CREATE_ALWAYS removes stale readiness before the launcher returns.
    WINDOWS_BREAKAWAY_STDOUT_FLAG,
    joinRemotePath(host, dir, MIOD_READINESS_FILENAME),
    WINDOWS_BREAKAWAY_STDERR_FLAG,
    joinRemotePath(host, dir, MIOD_LOG_FILENAME),
    // Preserve previous stderr for crash diagnosis across restart.
    WINDOWS_BREAKAWAY_STDERR_KEEP_PREVIOUS_FLAG,
    WINDOWS_BREAKAWAY_PROCESS_FILE_FLAG,
    joinRemotePath(host, dir, MIOD_WINDOWS_PROCESS_FILENAME),
    WINDOWS_BREAKAWAY_ENV_FLAG,
    `MIO_VERSION=${spec.fullVersion}`,
    WINDOWS_BREAKAWAY_ENV_FLAG,
    `MIO_USER_DATA=${spec.userDataDir}`,
    ...miodManagedLaunchEnv(spec).flatMap(([name, value]) => [
      WINDOWS_BREAKAWAY_ENV_FLAG,
      `${name}=${value}`
    ]),
    MIOD_WINDOWS_BREAKAWAY_CONTRACT.argsFlag,
    '--json',
    '--bind',
    spec.bindHost,
    '--port',
    String(spec.port)
  ])
}

export function hasWindowsMiodLaunchReport(output: string): boolean {
  return parseWindowsBreakawayLaunchReport(MIOD_WINDOWS_BREAKAWAY_CONTRACT, output) !== null
}

/** Return launched PID or surface native-breakaway refusal/failure. */
export function readWindowsMiodLaunchReport(output: string): number {
  const report = parseWindowsBreakawayLaunchReport(MIOD_WINDOWS_BREAKAWAY_CONTRACT, output)
  if (report?.method === 'breakaway') {
    return report.pid
  }
  if (report?.method === 'unavailable') {
    throw new MiodWindowsLaunchRefusedError(
      report.step ? `${report.reason} at ${report.step}` : report.reason
    )
  }
  if (report?.method === 'failed') {
    throw new MiodWindowsLaunchFailedError(
      `${report.reason}${report.step ? ` at ${report.step}` : ''} (code ${String(report.code ?? 0)})`
    )
  }
  throw new Error("miod's Windows launcher did not start the candidate: no launch report.")
}
