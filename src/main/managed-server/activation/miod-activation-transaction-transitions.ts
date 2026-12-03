import type { MiodActivationRecord } from './miod-activation-record'
import { MIOD_ACTIVATION_TRANSACTION_SCHEMA_VERSION } from './miod-activation-transaction-schema'
import type {
  MiodActivateTransaction,
  MiodRollbackTransaction
} from './miod-activation-transaction'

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

export function createMiodRollbackTransaction(options: {
  transactionId: string
  incumbentVersion: string
  targetVersion: string
  recordBefore: MiodActivationRecord
  recordAfter: MiodActivationRecord
  rescueDirName: string
  now: Date
}): MiodRollbackTransaction {
  const timestamp = options.now.toISOString()
  return {
    schemaVersion: MIOD_ACTIVATION_TRANSACTION_SCHEMA_VERSION,
    transactionId: options.transactionId,
    operation: 'rollback',
    phase: 'prepared',
    startedAt: timestamp,
    updatedAt: timestamp,
    incumbentVersion: options.incumbentVersion,
    targetVersion: options.targetVersion,
    recordBefore: options.recordBefore,
    recordAfter: options.recordAfter,
    rescue: { dirName: options.rescueDirName, state: 'pending' }
  }
}

export function withMiodRollbackPhase(
  transaction: MiodRollbackTransaction,
  phase: 'incumbent-stopped' | 'rollback-state-restored' | 'target-ready',
  now: Date
): MiodRollbackTransaction {
  return { ...transaction, phase, updatedAt: now.toISOString() }
}

export function withMiodRollbackRescue(
  transaction: MiodRollbackTransaction,
  state: 'captured' | 'empty',
  now: Date
): MiodRollbackTransaction {
  return {
    ...transaction,
    phase: 'rescue-captured',
    updatedAt: now.toISOString(),
    rescue: { dirName: transaction.rescue.dirName, state }
  }
}
