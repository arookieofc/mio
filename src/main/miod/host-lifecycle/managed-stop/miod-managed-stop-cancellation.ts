import { rmSync } from 'node:fs'
import type {
  MiodManagedStopCancellation,
  MiodManagedStopRequest
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'
import { claimMiodManagedStopDecision } from './miod-managed-stop-decision'
import { miodManagedStopRequestPath, readMiodManagedStopRequest } from './miod-managed-stop-request'

/** Dispatched stops cannot be canceled; their completion verdict remains authoritative. */
export function cancelMiodManagedStop(
  request: MiodManagedStopRequest
): MiodManagedStopCancellation['outcome'] {
  const outcome = claimMiodManagedStopDecision(request, 'canceled')
  if (outcome === 'canceled') {
    withdrawMiodManagedStopRequest(request)
  }
  return outcome
}

export function withdrawMiodManagedStopRequest(request: MiodManagedStopRequest): void {
  const path = miodManagedStopRequestPath(request.instance)
  try {
    if (readMiodManagedStopRequest(path).transactionId === request.transactionId) {
      rmSync(path, { force: true })
    }
  } catch {
    // The persisted decision fences this transaction even if its request is gone.
  }
}
