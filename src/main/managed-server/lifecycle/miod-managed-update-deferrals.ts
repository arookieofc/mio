import type { MiodManagedDeferral } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import type { MiodActivationRecord } from '../activation/miod-activation-record'

type RecordedDeferral = MiodManagedDeferral & { deferredAt: string }

/** Which activation a host is on: a version alone repeats when a host moves away and back. */
export type MiodIncumbent = Pick<MiodActivationRecord, 'active' | 'activatedAt'>

type StoredDeferral = RecordedDeferral & {
  /** The host's activation when the deferral was recorded. */
  incumbentAtDeferral: MiodIncumbent
}

const deferrals = new Map<string, StoredDeferral>()

export function recordManagedMiodUpdateDeferral(
  environmentId: string,
  deferral: MiodManagedDeferral,
  incumbent: MiodIncumbent,
  now = new Date()
): void {
  deferrals.set(environmentId, {
    ...deferral,
    deferredAt: now.toISOString(),
    incumbentAtDeferral: { active: incumbent.active, activatedAt: incumbent.activatedAt }
  })
}

export function clearManagedMiodUpdateDeferral(environmentId: string): void {
  deferrals.delete(environmentId)
}
