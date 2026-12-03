/** Which census an activation may plan on, and when it asks the candidate which daemons are alive. */
import type { MiodDeployOptions } from '../install/miod-remote-deploy'
import type { MiodActivationRecord } from './miod-activation-record'
import { planMiodUpdate, type MiodUpdateForce } from './miod-update-plan'
import {
  isAnsweredMiodTerminalCensus,
  type MiodTerminalCensus,
  UNVERIFIABLE_MIOD_TERMINAL_CENSUS
} from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import {
  censusNeedsHostDaemonProtocols,
  CURRENT_MIOD_DAEMON_PROTOCOL
} from './miod-daemon-protocol-crossing'

export type MiodUpdatePlan = ReturnType<typeof planMiodUpdate>

export function countedLockedRecord(
  options: Pick<MiodDeployOptions, 'censusRecord'>,
  record: MiodActivationRecord
): boolean {
  const counted = options.censusRecord
  return (
    !counted || (counted.active === record.active && counted.activatedAt === record.activatedAt)
  )
}

/** A census of another incumbent cannot authorize stopping this one. */
export function censusForLockedRecord(
  options: Pick<MiodDeployOptions, 'censusRecord' | 'census'>,
  record: MiodActivationRecord
): MiodTerminalCensus {
  return countedLockedRecord(options, record) ? options.census : UNVERIFIABLE_MIOD_TERMINAL_CENSUS
}

/** Old hosts cannot name mixed generations, nor a dead daemon count sessions; the candidate can. */
export function asksCandidateForLiveDaemons(
  census: MiodTerminalCensus,
  force: MiodUpdateForce | undefined
): boolean {
  // Only full force probes an uncounted census: a failed probe must not mark a deferred host incompatible.
  return (
    censusNeedsHostDaemonProtocols(census) ||
    (force === true && census.liveSessions === null && isAnsweredMiodTerminalCensus(census))
  )
}

export function miodUpdatePlanner(
  record: MiodActivationRecord,
  candidateVersion: string,
  force: MiodUpdateForce | undefined
): (census: MiodTerminalCensus, hostDaemonProtocols?: readonly number[]) => MiodUpdatePlan {
  return (census, hostDaemonProtocols) =>
    planMiodUpdate({
      record,
      candidateVersion,
      census,
      candidateDaemonProtocol: CURRENT_MIOD_DAEMON_PROTOCOL,
      ...(hostDaemonProtocols ? { hostDaemonProtocols } : {}),
      ...(force !== undefined ? { force } : {})
    })
}
