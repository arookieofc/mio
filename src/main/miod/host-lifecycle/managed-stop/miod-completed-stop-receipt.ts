import { lstatSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { z } from 'zod'
import { readNodeFileSyncWithinLimit } from '../../../../shared/file-content/node-bounded-file-reader'
import { writeDurableSecureJsonFile } from '../../../../shared/secure-storage/secure-file'
import { hasErrorCode } from '../../../daemon/endpoint/identity/daemon-process-inspection'
import {
  MIOD_STOP_RECEIPTS_DIRNAME,
  MiodCompletedStopReceiptSchema,
  MiodManagedStopRequestSchema,
  MiodDaemonRetirementRecordSchema,
  miodManagedStopRequestKey,
  type MiodCompletedStopReceipt,
  type MiodDaemonRetirementRecord,
  type MiodManagedStopRequest
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'

const RECEIPT_MAX_BYTES = 64 * 1024

type ReceiptKind = 'completed' | 'retirement' | 'decision'

export function miodStopReceiptPath(request: MiodManagedStopRequest, kind: ReceiptKind): string {
  const { transactionId, instance } = MiodManagedStopRequestSchema.parse(request)
  const suffix = kind === 'completed' ? '' : `.${kind}`
  return join(
    dirname(instance.lockPath),
    MIOD_STOP_RECEIPTS_DIRNAME,
    `${transactionId}${suffix}.json`
  )
}

/** Absent returns null; mismatched request receipts throw. */
export function readMiodStopReceipt<T extends { request: MiodManagedStopRequest }>(
  request: MiodManagedStopRequest,
  kind: ReceiptKind,
  schema: z.ZodType<T>
): T | null {
  const path = miodStopReceiptPath(request, kind)
  try {
    if (!lstatSync(path).isFile()) {
      throw new Error('miod_stop_receipt_unverifiable')
    }
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return null
    }
    throw error
  }
  const receipt = schema.parse(
    JSON.parse(readNodeFileSyncWithinLimit(path, RECEIPT_MAX_BYTES).buffer.toString('utf8'))
  )
  if (miodManagedStopRequestKey(receipt.request) !== miodManagedStopRequestKey(request)) {
    throw new Error('miod_stop_receipt_mismatch')
  }
  return receipt
}

function writeReceipt(request: MiodManagedStopRequest, kind: ReceiptKind, receipt: unknown): void {
  if (!writeDurableSecureJsonFile(miodStopReceiptPath(request, kind), receipt)) {
    throw new Error('miod_stop_receipt_permissions_unconfirmed')
  }
}

export function readMiodCompletedStopReceipt(
  request: MiodManagedStopRequest
): MiodCompletedStopReceipt | null {
  return readMiodStopReceipt(request, 'completed', MiodCompletedStopReceiptSchema)
}

/** Persist only after proven exit and fsync even existing receipts.
 * Missing retirement records remain unverifiable. */
export function persistMiodCompletedStopReceipt(
  request: MiodManagedStopRequest,
  exitedAt: Date
): MiodCompletedStopReceipt {
  const parsed = MiodManagedStopRequestSchema.parse(request)
  const retirement = parsed.retireIdleDaemon
    ? (readMiodDaemonRetirementRecord(parsed)?.retirement ?? 'unverifiable')
    : undefined
  const receipt = readMiodCompletedStopReceipt(parsed) ?? {
    schemaVersion: 1 as const,
    kind: 'miod_managed_stop_completed' as const,
    request: parsed,
    exitedAt: exitedAt.toISOString(),
    ...(retirement ? { retirement } : {})
  }
  writeReceipt(parsed, 'completed', receipt)
  return receipt
}

export function readMiodDaemonRetirementRecord(
  request: MiodManagedStopRequest
): MiodDaemonRetirementRecord | null {
  return readMiodStopReceipt(request, 'retirement', MiodDaemonRetirementRecordSchema)
}

export function persistMiodDaemonRetirementRecord(
  request: MiodManagedStopRequest,
  outcome: Pick<MiodDaemonRetirementRecord, 'retirement' | 'liveSessions' | 'reason'>
): void {
  writeReceipt(request, 'retirement', {
    schemaVersion: 1,
    kind: 'miod_managed_stop_retirement',
    request: MiodManagedStopRequestSchema.parse(request),
    // Name fields explicitly; extra in-process fields would fail the strict schema.
    retirement: outcome.retirement,
    liveSessions: outcome.liveSessions,
    reason: outcome.reason
  })
}
