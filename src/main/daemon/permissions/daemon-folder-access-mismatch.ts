// Scope the single main-process denial record to its daemon; replacement clears the notice.

import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import {
  classifyDaemonPtyCwd,
  type DaemonPtyCwdClass
} from '../../../shared/telemetry/daemon-adoption-telemetry'
import type { EventProps } from '../../../shared/telemetry/telemetry-event-classification'
import { track } from '../../telemetry/client'
import type { DaemonEndpointIdentity } from '../protocol/daemon-hello-protocol'

/** A fresh child of the current app may inherit different TCC access from the running daemon. */
export type FreshDaemonAccess = 'allowed' | 'denied' | 'unknown'

/** Renderer notices omit the canonical folder path. */
export type DaemonFolderAccessMismatchNotice = {
  daemonScope: string
  cwdClass: DaemonPtyCwdClass
  freshDaemonAccess: FreshDaemonAccess
}

type StoredMismatch = DaemonFolderAccessMismatchNotice & {
  daemonKey: string
  canonicalPath: string
  probedAtMs: number | null
  /** Count at most one restart outcome per denial. */
  outcomeReported: boolean
}

let stored: StoredMismatch | null = null

function emit(
  action: EventProps<'daemon_folder_access_notice'>['action'],
  cwdClass: DaemonPtyCwdClass
): void {
  try {
    track('daemon_folder_access_notice', { action, cwd_class: cwdClass })
  } catch {
    // Telemetry failure must not suppress the notice.
  }
}

function daemonKeyOf(identity: DaemonEndpointIdentity): string {
  return `${identity.pid}:${identity.startedAtMs}:${identity.launchNonce}`
}

/** Hash daemon identity and folder class so each remedy gets independent latches without exposing paths. */
function daemonScopeOf(daemonKey: string, cwdClass: DaemonPtyCwdClass): string {
  return createHash('sha256').update(`${daemonKey}:${cwdClass}`).digest('hex').slice(0, 16)
}

function entryFor(identity: DaemonEndpointIdentity | null): StoredMismatch | null {
  if (!identity || !stored || stored.daemonKey !== daemonKeyOf(identity)) {
    return null
  }
  return stored
}

/** Judge a restart from its first spawn in the denied folder class; prior same-daemon recovery clears evidence. */
function reportOutcomeIfReplacementDaemon(
  daemonKey: string,
  cwdClass: DaemonPtyCwdClass,
  fixed: boolean
): void {
  const prior = stored
  if (
    !prior ||
    prior.outcomeReported ||
    prior.daemonKey === daemonKey ||
    prior.cwdClass !== cwdClass
  ) {
    return
  }
  prior.outcomeReported = true
  emit(fixed ? 'restart_outcome_fixed' : 'restart_outcome_still_denied', cwdClass)
}

export function recordDaemonFolderAccessMismatch(
  identity: DaemonEndpointIdentity | null,
  cwd: string
): void {
  if (!identity) {
    return
  }
  const daemonKey = daemonKeyOf(identity)
  const cwdClass = classifyDaemonPtyCwd(cwd, homedir())
  reportOutcomeIfReplacementDaemon(daemonKey, cwdClass, false)
  stored = {
    daemonKey,
    daemonScope: daemonScopeOf(daemonKey, cwdClass),
    cwdClass,
    canonicalPath: cwd,
    freshDaemonAccess: 'unknown',
    probedAtMs: null,
    outcomeReported: false
  }
}

/** Clear only the same folder class: a readable ~/code does not prove Documents access. */
export function clearDaemonFolderAccessMismatch(
  identity: DaemonEndpointIdentity | null,
  cwd: string
): void {
  if (!identity) {
    return
  }
  const cwdClass = classifyDaemonPtyCwd(cwd, homedir())
  reportOutcomeIfReplacementDaemon(daemonKeyOf(identity), cwdClass, true)
  if (entryFor(identity)?.cwdClass === cwdClass) {
    stored = null
  }
}
