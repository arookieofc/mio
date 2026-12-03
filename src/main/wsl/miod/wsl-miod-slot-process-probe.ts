/** Whether any process runs from an miod slot: its server, or a terminal daemon a candidate spawned there, which outlives the candidate's stop. */
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { posixProcessArgsShellFunction } from '../../managed-server/install/miod-remote-host-support'
import { isMiodInstallDirLive } from '../../managed-server/install/miod-remote-gc'
import {
  execCommand,
  isUnconfirmedSshCommandTermination
} from '../../ssh/remote-exec/remote-exec-command'
import { joinRemotePath, type RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'
import type { MiodSlotOptions } from '../../managed-server/activation/miod-recovery-slot'

// Every shell running this probe carries it in argv, so the probe never counts itself.
const PROBE_MARKER = '__MIO_SLOT_PROCESS_PROBE__'

/** Prints LIVE, DEAD or UNKNOWN; anything unreadable is UNKNOWN. */
export function wslMiodSlotProcessProbeCommand(
  host: RemoteHostPlatform,
  slotDir: string,
  userDataDir: string
): string {
  const slot = quotePosixShell(`${slotDir.replace(/\/+$/u, '')}/`)
  const daemonDir = quotePosixShell(joinRemotePath(host, userDataDir, 'daemon'))
  const inSlot =
    'grep -F -e "$miod_slot" -e "$miod_real/" | ' + `grep -vF -- ${PROBE_MARKER} | grep -q .`
  return [
    `miod_slot=${slot}; miod_ddir=${daemonDir}; : ${PROBE_MARKER};`,
    // Node realpaths its entry, so a daemon behind a symlinked home names the resolved slot.
    'miod_real=$(cd "$miod_slot" 2>/dev/null && pwd -P) && [ -n "$miod_real" ] || { echo UNKNOWN; exit 0; };',
    posixProcessArgsShellFunction(),
    // A live daemon whose pid file names it must be identified, not skipped.
    'for miod_df in "$miod_ddir"/daemon-v*.pid; do [ -f "$miod_df" ] || continue;',
    'miod_dp=$(sed -n \'s/.*"pid":\\([0-9][0-9]*\\).*/\\1/p\' "$miod_df" | head -n 1);',
    '[ -n "$miod_dp" ] || continue; kill -0 "$miod_dp" 2>/dev/null || continue;',
    'miod_da=$(miod_args "$miod_dp") || { echo UNKNOWN; exit 0; };',
    `printf '%s\\n' "$miod_da" | ${inSlot} && { echo LIVE; exit 0; };`,
    'done;',
    // Capture first so the filters below never list themselves.
    'if miod_all=$(ps -ww -eo args= 2>/dev/null) && [ -n "$miod_all" ]; then :;',
    'elif [ -r /proc/self/cmdline ]; then',
    'miod_all=$(for miod_p in /proc/[0-9]*; do tr "\\000" " " < "$miod_p/cmdline" 2>/dev/null; echo; done);',
    'else echo UNKNOWN; exit 0; fi;',
    `if printf '%s\\n' "$miod_all" | ${inSlot}; then echo LIVE; else echo DEAD; fi`
  ].join(' ')
}

/** True unless both the server's pid file and a process scan prove nothing runs from the slot. */
export async function isWslMiodSlotInUse(slot: MiodSlotOptions, slotDir: string): Promise<boolean> {
  if (await isMiodInstallDirLive(slot, slotDir)) {
    return true
  }
  try {
    const answer = await execCommand(
      slot.conn,
      wslMiodSlotProcessProbeCommand(slot.host, slotDir, slot.userDataDir),
      { wrapCommand: true, signal: slot.signal }
    )
    return answer.trim().split('\n').at(-1)?.trim() !== 'DEAD'
  } catch (error) {
    if (isUnconfirmedSshCommandTermination(error)) {
      throw error
    }
    return true
  }
}
