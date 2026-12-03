/** macOS pins Local Network attribution at spawn: SSH-launched terminals can lose LAN access after sshd-session exits (#25934; Apple TN3179). Record the nearest session plus start time and matching slot PID; preserve earlier attribution while a live terminal daemon survives miod restarts. */
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { joinRemotePath, type RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'
import { MIOD_PID_FILENAME } from './miod-remote-host-support'

export const MIOD_LAUNCH_SSH_SESSION_FILENAME = '.miod-launch-ssh-session'

const LOCAL_NETWORK_PRIVACY_MAJOR = 15
// Bounds the ancestor walk; real chains are a few processes deep.
const MAX_ANCESTOR_DEPTH = 32

export function recordsMiodLaunchSshSession(host: RemoteHostPlatform): boolean {
  return host.os === 'darwin'
}

/** Choose the nearest sshd ancestor, which exits with this session; a listener farther up would remain alive. */
export function miodSshSessionAncestorShellFunction(): string {
  return (
    'miod_ssh_session() { miod_sp=$1; miod_si=0; ' +
    `while [ "$miod_si" -lt ${MAX_ANCESTOR_DEPTH} ]; do ` +
    'case "$miod_sp" in "" | *[!0-9]* | 0 | 1) return 1;; esac; ' +
    'miod_sc=$(ps -o comm= -p "$miod_sp" 2>/dev/null) || return 1; ' +
    'case "${miod_sc##*/}" in sshd*) ' +
    'miod_ss=$(ps -o lstart= -p "$miod_sp" 2>/dev/null) || return 1; ' +
    // Why unquoted: normalizes lstart's padding so a later read compares equal.
    'echo "$miod_sp" $miod_ss; return 0;; esac; ' +
    'miod_sp=$(ps -o ppid= -p "$miod_sp" 2>/dev/null | tr -d " "); ' +
    'miod_si=$((miod_si + 1)); done; return 1; };'
  )
}

/** Capture before detach without failing launch. */
export function captureMiodLaunchSshSessionCommand(): string {
  return (
    `${miodSshSessionAncestorShellFunction()} ` +
    'miod_session=$(miod_ssh_session "$$" 2>/dev/null) || miod_session=;'
  )
}

function recordPath(host: RemoteHostPlatform, userDataDir: string): string {
  return quotePosixShell(joinRemotePath(host, userDataDir, MIOD_LAUNCH_SSH_SESSION_FILENAME))
}

/** Return 0 for this root's live daemon, 1 for absence, 2 for unreadable argv; PID files alone may name recycled processes. */
function liveDaemonShellFunction(host: RemoteHostPlatform, userDataDir: string): string {
  const daemonDir = quotePosixShell(joinRemotePath(host, userDataDir, 'daemon'))
  return (
    `miod_daemon_live() { miod_ddir=${daemonDir}; for miod_df in "$miod_ddir"/daemon-v*.pid; do ` +
    '[ -f "$miod_df" ] || continue; ' +
    'miod_dp=$(sed -n \'s/.*"pid":\\([0-9][0-9]*\\).*/\\1/p\' "$miod_df" | head -n 1); ' +
    '[ -n "$miod_dp" ] || continue; ' +
    'kill -0 "$miod_dp" 2>/dev/null || continue; ' +
    'miod_da=$(ps -o args= -p "$miod_dp" 2>/dev/null); [ -n "$miod_da" ] || return 2; ' +
    'case "$miod_da" in *daemon-entry*"$miod_ddir"* | *"$miod_ddir"*daemon-entry*) return 0;; esac; ' +
    'done; return 1; };'
  )
}

/** After recording $!, preserve the live daemon's earlier session; otherwise record this launch's session. */
export function writeMiodLaunchSshSessionCommand(
  host: RemoteHostPlatform,
  userDataDir: string
): string {
  const file = recordPath(host, userDataDir)
  return (
    // First-deploy detach may run before miod creates its data root.
    `{ miod_bg=$!; ( umask 077; mkdir -p ${quotePosixShell(userDataDir)} ); ` +
    `${liveDaemonShellFunction(host, userDataDir)} ` +
    'miod_daemon_live; miod_dl=$?; ' +
    'if [ "$miod_dl" = 0 ]; then ' +
    `miod_prev=$(cat ${file}); rm -f ${file}; set -- $miod_prev; ` +
    `[ "$#" -lt 3 ] || { shift; ( umask 077; echo "$miod_bg" "$@" > ${file} ); }; ` +
    // Unreadable daemon identity leaves attribution unknown, never assigned to this launch.
    `elif [ "$miod_dl" = 2 ]; then rm -f ${file}; ` +
    `else rm -f ${file}; [ -z "$miod_session" ] || ` +
    `( umask 077; echo "$miod_bg" $miod_session > ${file} ); fi; :; } 2>/dev/null`
  )
}

export function miodLaunchSshSessionProbeCommand(
  host: RemoteHostPlatform,
  remoteInstallDir: string,
  userDataDir: string
): string {
  const file = recordPath(host, userDataDir)
  const pidFile = quotePosixShell(joinRemotePath(host, remoteInstallDir, MIOD_PID_FILENAME))
  return [
    'miod_mac=$(sw_vers -productVersion 2>/dev/null) || { echo NOT_APPLICABLE; exit 0; };',
    'miod_major=${miod_mac%%.*};',
    'case "$miod_major" in "" | *[!0-9]*) echo UNVERIFIABLE; exit 0;; esac;',
    `[ "$miod_major" -ge ${LOCAL_NETWORK_PRIVACY_MAJOR} ] || { echo NOT_APPLICABLE; exit 0; };`,
    `miod_rec=$(cat ${file} 2>/dev/null) || { echo NOT_RECORDED; exit 0; };`,
    `miod_pid=$(cat ${pidFile} 2>/dev/null);`,
    'set -- $miod_rec;',
    'case "$1:$2" in *[!0-9:]* | :* | *:) echo NOT_RECORDED; exit 0;; esac;',
    '[ "$1" = "$miod_pid" ] || { echo NOT_RECORDED; exit 0; };',
    'miod_sshd=$2; shift 2; miod_want=$*;',
    // A ps that can't list this shell can't prove another process absent.
    'ps -o pid= -p "$$" >/dev/null 2>&1 || { echo UNVERIFIABLE; exit 0; };',
    'miod_now=$(ps -o lstart= -p "$miod_sshd" 2>/dev/null); miod_now=$(echo $miod_now);',
    // A reused PID with another start time is a different process: the session is gone.
    'if [ -z "$miod_now" ] || [ "$miod_now" != "$miod_want" ]; then echo EXITED; else echo LIVE; fi'
  ].join(' ')
}

/** `not-recorded` covers older launches and clients: the condition is unknown, never assumed. */
export type MiodLaunchSshSession =
  | 'live'
  | 'exited'
  | 'unverifiable'
  | 'not-recorded'
  | 'not-applicable'

export function parseMiodLaunchSshSession(output: string): MiodLaunchSshSession {
  switch (output.trim().split('\n').pop()?.trim() ?? '') {
    case 'LIVE':
      return 'live'
    case 'EXITED':
      return 'exited'
    case 'NOT_RECORDED':
      return 'not-recorded'
    case 'NOT_APPLICABLE':
      return 'not-applicable'
    default:
      return 'unverifiable'
  }
}
