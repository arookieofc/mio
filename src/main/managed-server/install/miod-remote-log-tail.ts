// Decorate logged errors with a bounded redacted host tail, never telemetry; missing host evidence preserves the original failure.
import { redactString } from '../../../shared/observability/redactor'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { MIOD_LOG_FILENAME } from './miod-remote-host-support'
import { execCommand } from '../../ssh/remote-exec/remote-exec-command'
import {
  isWindowsRemoteHost,
  joinRemotePath,
  type RemoteHostPlatform
} from '../../ssh/remote-host/ssh-remote-platform'
import { miodWindowsSlotOpCommand, readMiodWindowsEncodedAnswer } from './miod-remote-windows-node'
import { MIOD_WINDOWS_LOG_TAIL_MARKER } from '../host-state/miod-windows-host-script'
import type { MiodRemoteExecTarget } from './miod-remote-runtime-control'

export const MIOD_LOG_TAIL_LINES = 40
export const MIOD_LOG_TAIL_MAX_BYTES = 8 * 1024
// Error decoration must not add an unbounded delay.
const MIOD_LOG_TAIL_TIMEOUT_MS = 10_000

export function miodLogTailCommand(host: RemoteHostPlatform, slotDir: string): string {
  const log = joinRemotePath(host, slotDir, MIOD_LOG_FILENAME)
  if (isWindowsRemoteHost(host)) {
    return miodWindowsSlotOpCommand(host, slotDir, 'log-tail', [
      log,
      String(MIOD_LOG_TAIL_MAX_BYTES)
    ])
  }
  return `tail -c ${MIOD_LOG_TAIL_MAX_BYTES} ${quotePosixShell(log)} 2>/dev/null || true`
}

export function parseMiodLogTail(host: RemoteHostPlatform, output: string): string | null {
  const raw = isWindowsRemoteHost(host)
    ? (readMiodWindowsEncodedAnswer(output, MIOD_WINDOWS_LOG_TAIL_MARKER) ?? '')
    : output
  const bounded = Buffer.from(raw, 'utf8').subarray(-MIOD_LOG_TAIL_MAX_BYTES).toString('utf8')
  const lines = bounded.replace(/\s+$/u, '').split(/\r?\n/u).slice(-MIOD_LOG_TAIL_LINES)
  const tail = redactString(lines.join('\n'))
  return tail.trim() ? tail : null
}

async function readMiodLogTail(
  target: MiodRemoteExecTarget,
  slotDir: string
): Promise<string | null> {
  try {
    // Observe cancellation failures without reusing the already-aborted request signal.
    const output = await execCommand(target.conn, miodLogTailCommand(target.host, slotDir), {
      wrapCommand: target.host.commandDialect !== 'powershell',
      timeoutMs: MIOD_LOG_TAIL_TIMEOUT_MS
    })
    return parseMiodLogTail(target.host, output)
  } catch (error) {
    console.warn('[ssh] Could not read the miod.log tail:', error)
    return null
  }
}

export async function withMiodLogTail(
  target: MiodRemoteExecTarget,
  slotDir: string,
  message: string
): Promise<string> {
  const tail = await readMiodLogTail(target, slotDir)
  return tail ? `${message}\nLast lines of miod.log:\n${tail}` : message
}
