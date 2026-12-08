import { invariant } from '../../../shared/invariants/runtime-invariant'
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
  invariant(
    transaction.phase === 'prepared',
    `cannot transition activation transaction to incumbent-stopped from ${transaction.phase}`
  )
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
  invariant(
    transaction.phase === 'incumbent-stopped',
    `cannot transition activation transaction to snapshot-captured from ${transaction.phase}`
  )
  invariant(
    transaction.snapshot.state === 'pending',
    `cannot capture activation snapshot twice (current state: ${transaction.snapshot.state})`
  )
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
  invariant(
    transaction.phase === 'snapshot-captured',
    `cannot transition activation transaction to candidate-ready from ${transaction.phase}`
  )
  invariant(
    transaction.snapshot.state !== 'pending',
    'cannot mark candidate ready while snapshot verdict is still pending'
  )
  invariant(
    recordAfter.active === transaction.candidateVersion,
    `recordAfter.active (${String(recordAfter.active)}) must match candidateVersion (${transaction.candidateVersion})`
  )
  return {
    ...transaction,
    phase: 'candidate-ready',
    updatedAt: now.toISOString(),
    recordAfter
  }
}
