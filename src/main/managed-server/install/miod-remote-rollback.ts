// Rollback restores a pre-activation snapshot: older builds may not understand newer state.
// Stop, rescue, restore, then launch; the rescue and fenced journal allow recovery of interrupted steps.
import { logMiodActivationOutcome } from '../activation/miod-activation-outcome-log'
import type { MiodHostTransport } from './miod-host-transport'
import type { MiodActivationRecord } from '../activation/miod-activation-record'
import type { MiodTerminalCensus } from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import type { MiodActivationVerdict } from '../activation/miod-activation-gate'
import type { MiodDaemonProtocolFacts } from '../activation/miod-daemon-protocol-crossing'
import { readMiodActivationRecord } from '../activation/miod-activation-record-store'
import { sameMiodActivationRecord } from '../activation/miod-activation-transaction'
import type { RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'
import {
  resolveMiodActivationReadinessTimeout,
  withMiodActivationLock
} from '../activation/miod-activation-lock'
import { miodActivationFenceRefusal } from '../activation/miod-activation-fence-hold'
import { MIOD_STARTUP_READINESS_TIMEOUT_MS } from '../../../shared/remote-runtime/miod-distribution/miod-profile-preflight'
import { rollbackMiodLocked } from '../lifecycle/miod-rollback-transition'

export type MiodRollbackOptions = {
  conn: MiodHostTransport
  host: RemoteHostPlatform
  remoteHome: string
  record: MiodActivationRecord
  nodePath: string
  userDataDir: string
  bindHost: string
  port: number
  census: MiodTerminalCensus
  /** Close terminal admission, then recount under the host lock; any failure is unverifiable. */
  recountCensus: () => Promise<MiodTerminalCensus>
  /** Reopen admission if rollback leaves the incumbent serving. */
  releaseIncumbentAdmission: () => Promise<void>
  /** Expected hash from the client's copy of the rollback target. */
  targetBuildHash: string
  /** Protocol facts from the same target bytes. */
  targetDaemonProtocol: MiodDaemonProtocolFacts
  readinessTimeoutMs?: number
  now?: () => Date
  sleep?: (ms: number) => Promise<void>
  signal?: AbortSignal
}

export type MiodRollbackResult =
  | { outcome: 'rolled-back'; target: string; discarded: string[]; verdict: MiodActivationVerdict }
  | { outcome: 'refused'; code: string; reason: string }
  | { outcome: 'failed'; code: string; reason: string }

export async function rollbackMiod(input: MiodRollbackOptions): Promise<MiodRollbackResult> {
  const options = {
    ...input,
    readinessTimeoutMs: resolveMiodActivationReadinessTimeout(
      input.readinessTimeoutMs,
      MIOD_STARTUP_READINESS_TIMEOUT_MS
    )
  }
  return logMiodActivationOutcome(
    `rollback to ${options.record.previous ?? 'none'}`,
    () =>
      withMiodActivationLock(
        options,
        async (lock) => {
          if (!sameMiodActivationRecord(await readMiodActivationRecord(options), options.record)) {
            return {
              outcome: 'refused',
              code: 'miod_rollback_record_changed',
              reason:
                'The host activation record changed while this rollback was waiting. Refresh the ' +
                'host state and review the new rollback target before trying again.'
            }
          }
          return rollbackMiodLocked(options, lock)
        },
        async () => {
          const { code, reason } = await miodActivationFenceRefusal(options, 'rollback')
          return { outcome: 'refused', code, reason }
        }
      ),
    ['rolled-back']
  )
}
