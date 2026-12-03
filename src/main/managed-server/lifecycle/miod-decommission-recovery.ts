import { writeMiodActivationRecord } from '../activation/miod-activation-record-store'
import type { MiodActivationRecoveryResult } from '../activation/miod-activation-recovery'
import type { MiodDecommissionRecoveryPlan } from './miod-decommission-transaction'
import { settleMiodDecommissionStop } from './miod-decommission-stop'
import {
  miodLivenessProbeCommand,
  miodLivenessProvenExited,
  parseMiodLiveness
} from '../install/miod-remote-launch'
import { execMiodRemote } from '../install/miod-remote-runtime-control'
import {
  ensureMiodSlotServing,
  miodSlotDir,
  resolveMiodSlotIdentity,
  type MiodSlotOptions
} from '../activation/miod-recovery-slot'

/** Only proven exit clears an interrupted decommission journal. */
export async function reconcileMiodDecommission(
  options: MiodSlotOptions,
  plan: MiodDecommissionRecoveryPlan
): Promise<MiodActivationRecoveryResult> {
  if (plan.action === 'keep-serving') {
    const identity = await resolveMiodSlotIdentity(options, plan.version)
    return {
      outcome: 'recovered',
      resolution: 'restored-incumbent',
      activeVersion: plan.version,
      readiness: await ensureMiodSlotServing(options, identity)
    }
  }
  if (plan.action === 'resume-stop') {
    const settlement = await settleMiodDecommissionStop(options, plan.request)
    if (settlement.state === 'unsettled') {
      return {
        outcome: 'refused',
        verdict: settlement.verdict,
        code: 'miod_recovery_decommission_unsettled',
        reason: settlement.reason
      }
    }
    if (settlement.state === 'withdrawn') {
      return reconcileMiodDecommission(options, {
        action: 'keep-serving',
        version: plan.request.version
      })
    }
    return reconcileMiodDecommission(options, {
      action: 'confirm-decommissioned',
      version: plan.request.version,
      record: plan.record
    })
  }
  // Live or unanswered slots retain the fence; only proven exit permits commit.
  const liveness = parseMiodLiveness(
    await execMiodRemote(
      options,
      miodLivenessProbeCommand(options.host, miodSlotDir(options, plan.version))
    )
  )
  if (!miodLivenessProvenExited(liveness)) {
    return {
      outcome: 'refused',
      verdict: liveness === 'LIVE' ? 'live' : 'unverifiable',
      code: 'miod_recovery_decommissioned_slot_not_exited',
      reason: `miod ${plan.version} is recorded as stopped but is ${liveness.toLowerCase()}.`
    }
  }
  if (plan.record) {
    await writeMiodActivationRecord(options, plan.record)
  }
  return { outcome: 'recovered', resolution: 'committed', activeVersion: null, readiness: null }
}
