import type { MiodActivationRecord } from './miod-activation-record'
import { MIOD_ACTIVATION_TRANSACTION_SCHEMA_VERSION } from './miod-activation-transaction-schema'
import type { MiodActivateTransaction } from './miod-activation-transaction'

export function createMiodActivationTransaction(options: {
  transactionId: string
  candidateVersion: string
  appVersion?: string
  recordBefore: MiodActivationRecord
  snapshotDirName: string
  now: Date
}): MiodActivateTransaction {
  const timestamp = options.now.toISOString()
  return {
    schemaVersion: MIOD_ACTIVATION_TRANSACTION_SCHEMA_VERSION,
    transactionId: options.transactionId,
    operation: 'activate',
    phase: 'prepared',
    startedAt: timestamp,
    updatedAt: timestamp,
    candidateVersion: options.candidateVersion,
    candidateAppVersion: options.appVersion ?? null,
    recordBefore: options.recordBefore,
    recordAfter: null,
    snapshot: { dirName: options.snapshotDirName, state: 'pending' }
  }
}

export function withMiodActivationIncumbentStopped(
  transaction: MiodActivateTransaction,
  now: Date
): MiodActivateTransaction {
  return {
    ...transaction,
    phase: 'incumbent-stopped',
    updatedAt: now.toISOString()
  }
}

export function withMiodActivationSnapshot(
  transaction: MiodActivateTransaction,
  state: 'captured' | 'empty',
  now: Date
): MiodActivateTransaction {
  return {
    ...transaction,
    phase: 'snapshot-captured',
    updatedAt: now.toISOString(),
    snapshot: { dirName: transaction.snapshot.dirName, state }
  }
}

export function withMiodActivationCandidateReady(
  transaction: MiodActivateTransaction,
  recordAfter: MiodActivationRecord,
  now: Date
): MiodActivateTransaction {
  return {
    ...transaction,
    phase: 'candidate-ready',
    updatedAt: now.toISOString(),
    recordAfter
  }
}
