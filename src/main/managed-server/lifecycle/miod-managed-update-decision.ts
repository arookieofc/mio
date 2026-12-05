import type { MiodManagedPastLiveTerminals } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import type { MiodActivationRecord } from '../activation/miod-activation-record'
import type { MiodUpdateForce } from '../activation/miod-update-plan'
import {
  refuseMiodHostDowngrade,
  type MiodHostVersionRefusal
} from '../activation/miod-host-version-admission'

export type ManagedMiodAutoUpdateSkip =
  | 'current'
  | 'no-template'
  | 'rolled-back'
  | 'failed-before'
  | 'migrating'
  | MiodHostVersionRefusal

/** Connect honors all skips; Update retries local failures/rollbacks; Force also lifts version skips. */
export type MiodUpdateIntent = 'connect' | 'update' | 'force'

export type ManagedMiodAutoUpdatePlan =
  | { action: 'update' }
  | { action: 'skip'; reason: ManagedMiodAutoUpdateSkip }

export function planManagedMiodAutoUpdate(input: {
  record: MiodActivationRecord
  candidateVersion: string | null
  appVersion: string
  failedBefore: boolean
}): ManagedMiodAutoUpdatePlan {
  const { record, candidateVersion } = input
  if (!candidateVersion) {
    return { action: 'skip', reason: 'no-template' }
  }
  if (record.active === candidateVersion) {
    return { action: 'skip', reason: 'current' }
  }
  if (record.rolledBackFrom === candidateVersion) {
    return { action: 'skip', reason: 'rolled-back' }
  }
  const refusal = refuseMiodHostDowngrade(record, candidateVersion, input.appVersion)
  if (refusal) {
    return { action: 'skip', reason: refusal }
  }
  // A stopped host has no serving fallback; retry even after a prior failed attempt.
  if (record.active === null && record.previous !== null) {
    return { action: 'update' }
  }
  return input.failedBefore ? { action: 'skip', reason: 'failed-before' } : { action: 'update' }
}

export function planMiodUpdateForIntent(
  intent: MiodUpdateIntent,
  input: Parameters<typeof planManagedMiodAutoUpdate>[0]
): ManagedMiodAutoUpdatePlan {
  if (intent === 'force') {
    return { action: 'update' }
  }
  if (intent === 'connect') {
    return planManagedMiodAutoUpdate(input)
  }
  const { rolledBackFrom: _retried, ...record } = input.record
  return planManagedMiodAutoUpdate({ ...input, record, failedBefore: false })
}

/** Full force over an uncounted census ends terminals miod runs itself, so it needs a confirmation, never a bare force. */
export function managedMiodUpdateForce(input: {
  force?: boolean
  pastLiveTerminals?: MiodManagedPastLiveTerminals
  /** The caller confirmed terminals miod runs itself end, as CLI `--force --yes` does. */
  endInProcessTerminals?: boolean
}): MiodUpdateForce | undefined {
  if (input.pastLiveTerminals) {
    return input.pastLiveTerminals.uncounted ? true : 'live-terminals'
  }
  if (!input.force) {
    return input.force
  }
  return input.endInProcessTerminals === true ? true : 'live-terminals'
}

export function admitMiodRecordForIntent(
  intent: MiodUpdateIntent,
  appVersion: string
): (record: MiodActivationRecord, candidateVersion: string) => string | null {
  return (record, candidateVersion) =>
    miodUpdateSkipRefusal(
      planMiodUpdateForIntent(intent, {
        record,
        candidateVersion,
        appVersion,
        failedBefore: false
      }),
      record,
      candidateVersion,
      appVersion
    )
}

export function miodUpdateSkipRefusal(
  plan: ManagedMiodAutoUpdatePlan,
  record: MiodActivationRecord,
  candidateVersion: string,
  appVersion: string
): string | null {
  if (plan.action !== 'skip' || plan.reason === 'current') {
    return null
  }
  return plan.reason === 'rolled-back'
    ? `This host's server rolled back from ${candidateVersion}, so a connect does not activate ` +
        'it again; choose Update or Force to retry it.'
    : `Mio ${record.activeAppVersion} last ran this host's server, newer than this ` +
        `Mio (${appVersion}). Update Mio to start it.`
}

/** Update anyway was confirmed over one incumbent build; a build activated since then voids it. */
export function admitConfirmedIncumbent(
  admit: (record: MiodActivationRecord, candidateVersion: string) => string | null,
  incumbentVersion: string | null
): (record: MiodActivationRecord, candidateVersion: string) => string | null {
  return (record, candidateVersion) =>
    record.active !== incumbentVersion
      ? "This host's server changed since the update was confirmed. Review it and update again."
      : admit(record, candidateVersion)
}
