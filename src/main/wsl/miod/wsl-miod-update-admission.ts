/** Reuse SSH update admission: keep newer, rolled-back or launch-rejected incumbents serving; fenced activation replans before committing. */
import {
  MIOD_HOST_NEWER_DEFERRAL_CODE,
  MIOD_UPDATE_WSL_MOVE_RUNNING_CODE,
  type WslHostDeferredUpdate
} from '../../../shared/remote-runtime/wsl-hosts/wsl-host-types'
import { refuseMiodHostDowngrade } from '../../managed-server/activation/miod-host-version-admission'
import type { ServeReadiness } from '../../server/serve-readiness'
import type { MiodActivationRecord } from '../../managed-server/activation/miod-activation-record'
import { readMiodActivationRecord } from '../../managed-server/activation/miod-activation-record-store'
import { readMiodActivationTransaction } from '../../managed-server/activation/miod-activation-transaction-store'
import { isWaitingMiodUpdateDeferral } from '../../managed-server/lifecycle/miod-managed-auto-update'
import {
  miodUpdateSkipRefusal,
  planMiodUpdateForIntent,
  type ManagedMiodAutoUpdatePlan,
  type MiodUpdateIntent
} from '../../managed-server/lifecycle/miod-managed-update-decision'
import {
  miodUpdateFailureThisLaunch,
  recordMiodUpdateFailedThisLaunch,
  type MiodUpdateFailure,
  type MiodUpdateFailureHost
} from '../../managed-server/lifecycle/miod-managed-update-failure-memory'
import { MIOD_ACTIVATION_POLICY_REFUSED_CODE } from '../../managed-server/activation/miod-installed-activation'
import type { MiodSlotOptions } from '../../managed-server/activation/miod-recovery-slot'
import { adoptRunningMiodVersion } from '../../managed-server/activation/miod-running-version-adoption'
import type { WslMiodLaunch } from './wsl-miod-launch-contract'

type WslMiodReadyLaunch = Extract<WslMiodLaunch, { outcome: 'ready' }>

export type WslMiodUpdateAdmission =
  | {
      action: 'serve'
      version: string
      readiness: ServeReadiness
      deferredUpdate: WslHostDeferredUpdate | null
    }
  /** Another run holds the host fence; a later connect adopts or deploys. */
  | { action: 'defer'; deferredUpdate: WslHostDeferredUpdate }
  /** Deploy this app's build on this record. */
  | { action: 'deploy'; record: MiodActivationRecord }

export async function admitWslMiodUpdate(args: {
  slot: MiodSlotOptions
  record: MiodActivationRecord
  candidateVersion: string
  appVersion: string
  host: MiodUpdateFailureHost
  intent: MiodUpdateIntent
  /** A project move to this distro runs here: a redeploy would cut it off, even when forced. */
  moveRunning?: boolean
}): Promise<WslMiodUpdateAdmission> {
  const { record, candidateVersion, appVersion } = args
  if (!record.active) {
    return { action: 'deploy', record }
  }
  const failure = miodUpdateFailureThisLaunch(args.host)
  const plan = planMiodUpdateForIntent(args.intent, {
    record,
    candidateVersion,
    appVersion,
    failedBefore: failure !== null
  })
  const heldForMove = args.moveRunning === true && plan.action === 'update'
  if (!heldForMove && (plan.action !== 'skip' || plan.reason === 'current')) {
    return { action: 'deploy', record }
  }
  const adopted = await adoptRunningMiodVersion(args.slot, record, candidateVersion)
  if (!adopted) {
    // Nothing active any more: deploy on the record the wake read; its fenced admission re-plans.
    return { action: 'deploy', record: await readMiodActivationRecord(args.slot) }
  }
  if ('outcome' in adopted) {
    const { candidateVersion: version, code, reason, forceable } = adopted
    return {
      action: 'defer',
      deferredUpdate: { candidateVersion: version, code, reason, forceable: forceable === true }
    }
  }
  return {
    action: 'serve',
    version: adopted.version,
    readiness: adopted.readiness,
    deferredUpdate:
      adopted.version === candidateVersion
        ? null
        : heldForMove
          ? {
              candidateVersion,
              code: MIOD_UPDATE_WSL_MOVE_RUNNING_CODE,
              reason:
                'A project is moving to this WSL host; its server updates once the move finishes.',
              forceable: false
            }
          : skippedUpdateHint(plan, failure, record, candidateVersion, appVersion)
  }
}

/** The launch an admission ends in, or the record to deploy on. */
export async function admitWslMiodLaunch(
  args: Parameters<typeof admitWslMiodUpdate>[0],
  distro: string,
  readyLaunch: (serving: {
    fullVersion: string
    readiness: ServeReadiness
  }) => Promise<WslMiodReadyLaunch>
): Promise<WslMiodLaunch | MiodActivationRecord> {
  const admission = await admitWslMiodUpdate(args)
  if (admission.action === 'deploy') {
    return admission.record
  }
  if (admission.action === 'defer') {
    return { outcome: 'deferred', distro, ...admission.deferredUpdate }
  }
  const ready = await readyLaunch({
    fullVersion: admission.version,
    readiness: admission.readiness
  })
  return admission.deferredUpdate ? { ...ready, deferredUpdate: admission.deferredUpdate } : ready
}

/** Offer Update/Force for retriable host deferrals; newer hosts get no hint because Update cannot change that refusal. */
function skippedUpdateHint(
  plan: ManagedMiodAutoUpdatePlan,
  failure: MiodUpdateFailure | null,
  record: MiodActivationRecord,
  candidateVersion: string,
  appVersion: string
): WslHostDeferredUpdate | null {
  if (plan.action !== 'skip') {
    return null
  }
  if (plan.reason === 'failed-before' && failure) {
    return { candidateVersion, ...failure, forceable: true }
  }
  const refusal =
    plan.reason === 'rolled-back'
      ? miodUpdateSkipRefusal(plan, record, candidateVersion, appVersion)
      : null
  return refusal
    ? {
        candidateVersion,
        code: MIOD_ACTIVATION_POLICY_REFUSED_CODE,
        reason: refusal,
        forceable: true
      }
    : null
}

/** Do not retry rejected/thrown incumbent updates this launch, matching SSH. Waits/policy refusals never attempted activation and record no failure. */
export function recordWslMiodUpdateFailure(
  host: MiodUpdateFailureHost,
  incumbentVersion: string | null,
  failure: MiodUpdateFailure | null
): void {
  if (incumbentVersion && failure) {
    recordMiodUpdateFailedThisLaunch(host, failure)
  }
}

export function wslMiodDeferralFailure(deployed: {
  code: string
  reason: string
}): MiodUpdateFailure | null {
  return isWaitingMiodUpdateDeferral(deployed.code) ||
    deployed.code === MIOD_ACTIVATION_POLICY_REFUSED_CODE
    ? null
    : { code: deployed.code, reason: deployed.reason }
}

/** A policy refusal over a host a newer Mio runs gets its own code: an Update cannot pass it. */
export async function wslMiodDeferralCode(
  slot: MiodSlotOptions,
  deployed: { code: string; fullVersion: string },
  appVersion: string
): Promise<string> {
  if (deployed.code !== MIOD_ACTIVATION_POLICY_REFUSED_CODE) {
    return deployed.code
  }
  const record = await readMiodActivationRecord(slot).catch(() => null)
  return record && refuseMiodHostDowngrade(record, deployed.fullVersion, appVersion)
    ? MIOD_HOST_NEWER_DEFERRAL_CODE
    : deployed.code
}

/** The record only once the incumbent is back and no journal awaits recovery; else null. */
export async function readRestoredWslMiodRecord(
  slot: MiodSlotOptions,
  incumbent: string
): Promise<MiodActivationRecord | null> {
  // Unreadable transaction state proves no restoration; preserve the rejection.
  if (await readMiodActivationTransaction(slot).catch(() => true)) {
    return null
  }
  const record = await readMiodActivationRecord(slot).catch(() => null)
  return record?.active === incumbent ? record : null
}
