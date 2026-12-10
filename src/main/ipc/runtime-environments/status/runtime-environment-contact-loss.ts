import {
  runtimeHostStatusBlockedReason,
  type RuntimeHostStatusResponse
} from '../../../../shared/remote-runtime/host-status/runtime-host-status'
import type { RemoteRuntimeSharedConnectionDiagnostics } from '../../../../shared/remote-runtime/control/remote-runtime-shared-control-types'
/** Longest quiet spell between failures that still counts as one outage. Mio's slowest retry is
 *  5 minutes apart; a longer gap means it was not trying (the computer slept), so the old
 *  failures say nothing about now. */
const MAX_FAILURE_GAP_MS = 6 * 60_000

/** The dial failed or nothing answered: no evidence the server is there. */
const UNREACHED_CODES: ReadonlySet<string> = new Set([
  'remote_runtime_unavailable',
  'runtime_timeout',
  'runtime_unavailable'
])

type Outage = {
  since: number
  lastFailureAt: number
  failures: number
  /** The control socket's last counted reconnect attempt, so one attempt counts once. */
  reconnectAttempt?: number
}

/** Environment id → its current run of failed contacts. Only fed by dials Mio already makes. */
const outages = new Map<string, Outage>()

function noteReached(environmentId: string): void {
  outages.delete(environmentId)
}

function noteUnreached(environmentId: string, now: number, reconnectAttempt?: number): void {
  const outage = outages.get(environmentId)
  if (!outage || now - outage.lastFailureAt > MAX_FAILURE_GAP_MS) {
    outages.set(environmentId, { since: now, lastFailureAt: now, failures: 1, reconnectAttempt })
    return
  }
  if (reconnectAttempt !== undefined && reconnectAttempt === outage.reconnectAttempt) {
    return
  }
  outage.failures += 1
  outage.lastFailureAt = now
  if (reconnectAttempt !== undefined) {
    outage.reconnectAttempt = reconnectAttempt
  }
}

/** A health probe's outcome. A refusal (revoked pairing, replaced server) still came from the
 *  server, so it counts as reached; Mio's own refusals (asleep, disconnected) count as nothing. */
export function noteRuntimeEnvironmentStatusContact(
  environmentId: string,
  response: RuntimeHostStatusResponse,
  now = Date.now()
): void {
  if (response.ok || runtimeHostStatusBlockedReason(response)) {
    noteReached(environmentId)
  } else if (UNREACHED_CODES.has(response.error.code)) {
    noteUnreached(environmentId, now)
  }
}

/** The shared control socket's state: ready is an answer, each reconnect attempt is a failed
 *  contact (other diagnostics changes while reconnecting are not new attempts). */
export function noteRuntimeEnvironmentSharedControlContact(
  environmentId: string,
  diagnostics: Pick<RemoteRuntimeSharedConnectionDiagnostics, 'state' | 'reconnectAttempt'>,
  now = Date.now()
): void {
  if (diagnostics.state === 'ready') {
    noteReached(environmentId)
  } else if (diagnostics.state === 'reconnecting') {
    noteUnreached(environmentId, now, diagnostics.reconnectAttempt)
  }
}

/** A recovery brought the server back; its new connection starts with a clean record. */
export function clearRuntimeEnvironmentContactLoss(environmentId: string): void {
  outages.delete(environmentId)
}
