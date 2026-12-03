// Wait on-host in one bounded exec; repeated SSH polling spawned process bursts and triggered Windows EDR.
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import {
  isWindowsRemoteHost,
  joinRemotePath,
  type RemoteHostPlatform
} from '../../ssh/remote-host/ssh-remote-platform'
import {
  MIOD_PID_FILENAME,
  MIOD_PID_MACHINE_FILENAME,
  MIOD_READINESS_FILENAME,
  MIOD_READINESS_MAX_BYTES,
  MIOD_LAUNCH_MACHINE_COMMAND,
  POSIX_NO_SUCH_PROCESS_CASE
} from './miod-remote-host-support'
import {
  parseMiodReadinessOutput,
  readMiodReadinessCommand,
  type MiodReadinessParse
} from './miod-remote-launch'
import { miodWindowsSlotOpCommand, readMiodWindowsEncodedAnswer } from './miod-remote-windows-node'
import { MIOD_WINDOWS_READINESS_MARKER } from '../host-state/miod-windows-host-script'

// Stay below the 30-second exec timeout so waits can answer before channel expiry.
export const MIOD_READINESS_WAIT_MAX_SECONDS = 20

const MIOD_LAUNCH_EXITED_MARKER = 'MIOD_LAUNCH_EXITED'

function posixReadinessWaitCommand(
  host: RemoteHostPlatform,
  remoteInstallDir: string,
  waitSeconds: number
): string {
  const file = quotePosixShell(joinRemotePath(host, remoteInstallDir, MIOD_READINESS_FILENAME))
  const read = `head -c ${MIOD_READINESS_MAX_BYTES + 1} ${file} 2>/dev/null`
  const pidFile = quotePosixShell(joinRemotePath(host, remoteInstallDir, MIOD_PID_FILENAME))
  const pidMachine = quotePosixShell(
    joinRemotePath(host, remoteInstallDir, MIOD_PID_MACHINE_FILENAME)
  )
  return [
    // Fail early only on proven exit from the launching machine; shared homes and unverified PIDs must keep waiting.
    `miod_launch_here() { miod_recorded=$(cat ${pidMachine} 2>/dev/null) && [ -n "$miod_recorded" ] && [ "$miod_recorded" = "$(${MIOD_LAUNCH_MACHINE_COMMAND} 2>/dev/null)" ]; };`,
    `miod_launch_exited() { miod_launch_here || return 1; pid=$(cat ${pidFile} 2>/dev/null); case "$pid" in "" | *[!0-9]*) return 1;; esac;`,
    `probe_error=$(LC_ALL=C kill -0 "$pid" 2>&1) || { case "$probe_error" in ${POSIX_NO_SUCH_PROCESS_CASE}) return 0;; esac; return 1; };`,
    'case "$(ps -o stat= -p "$pid" 2>/dev/null)" in Z*) return 0;; esac; return 1; };',
    // Probe fractional sleep once; POSIX hosts may support only integer seconds.
    'if sleep 0.05 2>/dev/null; then miod_readiness_wait_step=0.05; miod_readiness_full_every=5;',
    'else miod_readiness_wait_step=1; miod_readiness_full_every=1; fi;',
    // Bound elapsed time, not iterations: slow filesystem reads otherwise overrun the client exec deadline.
    `miod_readiness_wait_end=$(($(date +%s) + ${waitSeconds})); miod_readiness_polls=0;`,
    // Between full checks (every 0.25 s) only a builtin test watches for the file, so polling spawns nothing.
    `while :; do if [ -s ${file} ] || [ $((miod_readiness_polls % miod_readiness_full_every)) -eq 0 ]; then`,
    '[ "$(date +%s)" -lt "$miod_readiness_wait_end" ] || break;',
    `[ "$(${read} | wc -l)" -gt 0 ] && break;`,
    `[ "$(${read} | wc -c)" -gt ${MIOD_READINESS_MAX_BYTES} ] && break;`,
    `miod_launch_exited && { echo ${MIOD_LAUNCH_EXITED_MARKER}; break; };`,
    'fi; miod_readiness_polls=$((miod_readiness_polls + 1)); sleep "$miod_readiness_wait_step"; done;',
    `${read} || true`
  ].join(' ')
}

export function miodReadinessWaitCommand(
  host: RemoteHostPlatform,
  remoteInstallDir: string,
  waitSeconds: number
): string {
  const seconds = Math.max(0, Math.min(MIOD_READINESS_WAIT_MAX_SECONDS, Math.ceil(waitSeconds)))
  if (!isWindowsRemoteHost(host)) {
    return posixReadinessWaitCommand(host, remoteInstallDir, seconds)
  }
  return miodWindowsSlotOpCommand(host, remoteInstallDir, 'readiness-wait', [
    joinRemotePath(host, remoteInstallDir, MIOD_READINESS_FILENAME),
    String(MIOD_READINESS_MAX_BYTES),
    String(seconds)
  ])
}

export function parseMiodReadinessWaitOutput(
  host: RemoteHostPlatform,
  output: string
): MiodReadinessParse {
  return parseMiodReadinessOutput(
    isWindowsRemoteHost(host)
      ? (readMiodWindowsEncodedAnswer(output, MIOD_WINDOWS_READINESS_MARKER) ?? '')
      : withoutLaunchExitedMarker(output)
  )
}

export function miodLaunchExitedDuringWait(host: RemoteHostPlatform, output: string): boolean {
  return !isWindowsRemoteHost(host) && output.startsWith(`${MIOD_LAUNCH_EXITED_MARKER}\n`)
}

function withoutLaunchExitedMarker(output: string): string {
  return output.startsWith(`${MIOD_LAUNCH_EXITED_MARKER}\n`)
    ? output.slice(MIOD_LAUNCH_EXITED_MARKER.length + 1)
    : output
}

export function readMiodReadinessNowCommand(
  host: RemoteHostPlatform,
  remoteInstallDir: string
): string {
  // Windows host wait with zero delay substitutes for the unavailable head command.
  return isWindowsRemoteHost(host)
    ? miodReadinessWaitCommand(host, remoteInstallDir, 0)
    : readMiodReadinessCommand(host, remoteInstallDir)
}
