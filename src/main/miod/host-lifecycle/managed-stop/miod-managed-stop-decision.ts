// Exclusive hard links arbitrate stop versus cancel; cancel cannot succeed once dispatch wins.
import { linkSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { writeDurableSecureJsonFile } from '../../../../shared/secure-storage/secure-file'
import {
  MiodManagedStopDecisionSchema,
  MiodManagedStopRequestSchema,
  type MiodManagedStopDecision,
  type MiodManagedStopRequest
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'
import { miodStopReceiptPath, readMiodStopReceipt } from './miod-completed-stop-receipt'
import { hasErrorCode } from '../../../daemon/endpoint/identity/daemon-process-inspection'

type MiodManagedStopDecisionValue = MiodManagedStopDecision['decision']

export function readMiodManagedStopDecision(
  request: MiodManagedStopRequest
): MiodManagedStopDecisionValue | null {
  return readMiodStopReceipt(request, 'decision', MiodManagedStopDecisionSchema)?.decision ?? null
}

export function claimMiodManagedStopDecision(
  input: MiodManagedStopRequest,
  decision: MiodManagedStopDecisionValue
): MiodManagedStopDecisionValue {
  const request = MiodManagedStopRequestSchema.parse(input)
  const path = miodStopReceiptPath(request, 'decision')
  const staged = `${path}.${process.pid}.${randomUUID()}.staged`
  const record: MiodManagedStopDecision = {
    schemaVersion: 1,
    kind: 'miod_managed_stop_decision',
    request,
    decision
  }
  if (!writeDurableSecureJsonFile(staged, record)) {
    rmSync(staged, { force: true })
    throw new Error('miod_managed_stop_decision_permissions_unconfirmed')
  }
  try {
    linkSync(staged, path)
    return decision
  } catch (error) {
    if (!hasErrorCode(error, 'EEXIST')) {
      throw error
    }
    const standing = readMiodManagedStopDecision(request)
    if (!standing) {
      throw new Error('miod_managed_stop_decision_unverifiable')
    }
    return standing
  } finally {
    rmSync(staged, { force: true })
  }
}
