import type { MiodActivationRecord } from './miod-activation-record'
import {
  isAnsweredMiodTerminalCensus,
  type MiodTerminalCensus
} from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import {
  assessMiodLiveDaemonCrossing,
  describeDaemonProtocols
} from './miod-daemon-protocol-crossing'

import type { MiodDaemonProtocolFacts } from './miod-daemon-protocol-crossing'

type MiodUpdateDecision =
  | { action: 'noop'; reason: string }
  | {
      action: 'proceed'
      preservesLiveDaemon: boolean
      notes: string[]
    }
  | {
      action: 'defer'
      code: MiodUpdateDeferCode
      reason: string
      /** Full force may pass this: an answered, uncounted census, once the candidate proves no daemon. */
      forceable?: true
    }

/** A recount that lost the first census's in-process count cannot show no in-process terminal is starting. */
export function recountLostInProcessCount(
  first: MiodTerminalCensus,
  recounted: MiodTerminalCensus
): MiodUpdateDecision | null {
  return typeof first.inProcessSessions === 'number' &&
    typeof recounted.inProcessSessions !== 'number'
    ? {
        action: 'defer',
        code: 'miod_update_terminal_census_unavailable',
        reason:
          'The server could not count the terminals it runs itself right before the stop, so ' +
          'nothing was stopped. Mio will try the update again.'
      }
    : null
}

/** `live-terminals` passes only a counted live-terminal deferral, never an uncounted census. */
export type MiodUpdateForce = boolean | 'live-terminals'

export type MiodUpdateDeferCode =
  | 'miod_update_terminals_running'
  | 'miod_update_terminal_census_unavailable'
  | 'miod_update_strands_live_terminals'
  | 'miod_update_daemon_protocol_unverifiable'
  | 'miod_update_ends_in_process_terminals'

/** Defer live-session mixed-build pairs unless the operator chooses force; force cannot authorize an unsupported daemon protocol. */
export function planMiodUpdate(input: {
  record: MiodActivationRecord
  candidateVersion: string
  census: MiodTerminalCensus
  candidateDaemonProtocol: MiodDaemonProtocolFacts
  /** Daemon generations the candidate found alive on the host; consulted when the census cannot name them, or under force when it is uncounted. */
  hostDaemonProtocols?: readonly number[]
  force?: MiodUpdateForce
}): MiodUpdateDecision {
  if (input.record.active === input.candidateVersion) {
    return {
      action: 'noop',
      reason: `${input.candidateVersion} is already the active version; nothing to restart.`
    }
  }
  // An uncounted or pre-field in-process count stays unknown here; only force may pass it, below.
  const inProcess = input.census.inProcessSessions ?? 0
  // In-process terminals cannot survive restart; force cannot override a counted one, with or without a daemon.
  if (inProcess > 0) {
    return {
      action: 'defer',
      code: 'miod_update_ends_in_process_terminals',
      reason:
        `${inProcess} terminal${inProcess === 1 ? ' runs' : 's run'} inside the miod process ` +
        'itself because its terminal daemon is degraded or not running. Any restart ends ' +
        `${inProcess === 1 ? 'it' : 'them'}, and forcing the update cannot keep ` +
        `${inProcess === 1 ? 'it' : 'them'} alive. Close ${inProcess === 1 ? 'it' : 'them'}, ` +
        'then update.'
    }
  }
  const crossing = assessMiodLiveDaemonCrossing(
    input.census,
    input.candidateDaemonProtocol,
    input.hostDaemonProtocols
  )
  // Force can accept mixed builds, never unreachable terminals.
  if (crossing.state === 'strands-live-terminals') {
    return {
      action: 'defer',
      code: 'miod_update_strands_live_terminals',
      reason:
        `A terminal daemon on this host speaks ${describeDaemonProtocols(crossing.unattachable)}, ` +
        `which miod ${input.candidateVersion} cannot attach to. Restarting now would leave ` +
        'any terminals it runs unreachable. Update when no terminals are running.'
    }
  }
  const { liveSessions } = input.census
  // The census answered and the candidate proved every daemon generation dead: no daemon terminal can be stranded.
  if (
    liveSessions === null &&
    input.force === true &&
    input.hostDaemonProtocols?.length === 0 &&
    isAnsweredMiodTerminalCensus(input.census)
  ) {
    return {
      action: 'proceed',
      preservesLiveDaemon: false,
      notes: [
        input.census.inProcessSessions === 0
          ? 'Forced while no terminal daemon is running and miod runs no terminals itself.'
          : 'Forced while no terminal daemon is running. This miod cannot count the terminals ' +
            'it runs itself, and they end with the restart.'
      ]
    }
  }
  // Only an uncounted census the server answered can pass on a later force; a counted one never can.
  const forceable = liveSessions === null && isAnsweredMiodTerminalCensus(input.census)
  // A census that never reached a daemon names the check that blocked it, not a silent daemon (#51014).
  if (liveSessions === null && input.census.unansweredBecause && input.force !== true) {
    return {
      action: 'defer',
      code: 'miod_update_terminal_census_unavailable',
      reason:
        `${input.census.unansweredBecause} So this update cannot tell whether work is running ` +
        'on the host, and it waits. Retry once that clears.'
    }
  }
  if (input.force && crossing.state === 'unverifiable') {
    return {
      action: 'defer',
      code: 'miod_update_daemon_protocol_unverifiable',
      ...(forceable ? { forceable: true } : {}),
      // Under full force an unwoken incumbent still names its check, not a silent daemon (#51014).
      reason: input.census.unansweredBecause
        ? `${input.census.unansweredBecause} So this update cannot show that miod ` +
          `${input.candidateVersion} will reach any terminals it is forced past. Retry once ` +
          'that clears.'
        : 'The terminal daemon did not report its protocol, so this update cannot show that ' +
          `miod ${input.candidateVersion} will reach the terminals it is forced past. Retry ` +
          'when the daemon answers or has stopped.'
    }
  }
  if (liveSessions === null) {
    if (input.force !== true) {
      return {
        action: 'defer',
        code: 'miod_update_terminal_census_unavailable',
        ...(forceable ? { forceable: true } : {}),
        reason:
          'The terminal daemon did not answer a session count, so this update cannot tell ' +
          'whether work is running on the host. Retry, or force the update: it goes ahead only ' +
          'if no terminal daemon is running, and terminals miod runs itself end.'
      }
    }
    return {
      action: 'proceed',
      // Unknown census must preserve possible live sessions; never assume the daemon replaceable.
      preservesLiveDaemon: true,
      notes: [
        'Forced with an unverifiable session count. Planning as if terminals are live: the ' +
          'daemon will be preserved across the restart, and the outgoing version directory ' +
          'stays pinned against GC.'
      ]
    }
  }
  if (liveSessions > 0 && !input.force) {
    return {
      action: 'defer',
      code: 'miod_update_terminals_running',
      reason:
        `${liveSessions} terminal${liveSessions === 1 ? ' is' : 's are'} running on this host. ` +
        'The restart would not kill them — the daemon is preserved — but the host would run ' +
        `miod ${input.candidateVersion} against a daemon forked from ` +
        `${input.record.active ?? 'the previous build'} until they all exit. Update when the ` +
        'host is idle, or force it.'
    }
  }
  if (liveSessions > 0) {
    return {
      action: 'proceed',
      preservesLiveDaemon: true,
      notes: [
        `Forced with ${liveSessions} live terminal${liveSessions === 1 ? '' : 's'}. They survive ` +
          'the restart on the existing daemon; the outgoing version directory stays pinned ' +
          'against GC because that daemon was forked from it.'
      ]
    }
  }
  return {
    action: 'proceed',
    // At zero sessions daemon-init can safely replace the old daemon.
    preservesLiveDaemon: false,
    notes: [
      'No terminals are running, so the daemon is replaced by one forked from the new bundle.'
    ]
  }
}
