// Only process-exited may commit; dispatched phases nest under prepared for released readers.
import {
  serializeMiodActivationRecord,
  withDeactivatedVersion,
  withDeactivatedVersionCommitted,
  type MiodActivationRecord
} from '../activation/miod-activation-record'
import { MIOD_ACTIVATION_TRANSACTION_SCHEMA_VERSION } from '../activation/miod-activation-transaction-schema'
import type { MiodManagedStopRequest } from '../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'

export type MiodDecommissionTransaction = {
  schemaVersion: typeof MIOD_ACTIVATION_TRANSACTION_SCHEMA_VERSION
  transactionId: string
  operation: 'decommission'
  phase: 'prepared' | 'stop-dispatched' | 'process-exited'
  startedAt: string
  updatedAt: string
  activeVersion: string
  recordBefore: MiodActivationRecord
  recordAfter: MiodActivationRecord
  request: MiodManagedStopRequest | null
}

/** Released desktops drop this field. */
type MiodDecommissionDispatch = {
  phase: 'stop-dispatched' | 'process-exited'
  request: MiodManagedStopRequest
}

type MiodDecommissionJournal = Omit<MiodDecommissionTransaction, 'phase' | 'request'> & {
  phase: 'prepared'
  request: null
  dispatched?: MiodDecommissionDispatch
}

export type MiodDecommissionRecoveryPlan =
  | { action: 'confirm-decommissioned'; version: string; record: MiodActivationRecord | null }
  /** Completion or cancellation must settle a possibly delivered request. */
  | { action: 'resume-stop'; request: MiodManagedStopRequest; record: MiodActivationRecord }
  | { action: 'keep-serving'; version: string }

export function createMiodDecommissionTransaction(options: {
  transactionId: string
  recordBefore: MiodActivationRecord & { active: string }
  now: Date
}): MiodDecommissionTransaction {
  const timestamp = options.now.toISOString()
  return {
    schemaVersion: MIOD_ACTIVATION_TRANSACTION_SCHEMA_VERSION,
    transactionId: options.transactionId,
    operation: 'decommission',
    phase: 'prepared',
    startedAt: timestamp,
    updatedAt: timestamp,
    activeVersion: options.recordBefore.active,
    recordBefore: options.recordBefore,
    recordAfter: withDeactivatedVersion(options.recordBefore),
    request: null
  }
}

export function withMiodDecommissionStopDispatched(
  transaction: MiodDecommissionTransaction,
  request: MiodManagedStopRequest,
  now: Date
): MiodDecommissionTransaction {
  return { ...transaction, phase: 'stop-dispatched', updatedAt: now.toISOString(), request }
}

export function withMiodDecommissionProcessExited(
  transaction: MiodDecommissionTransaction,
  now: Date
): MiodDecommissionTransaction {
  return { ...transaction, phase: 'process-exited', updatedAt: now.toISOString() }
}

/** Keep top-level prepared so released readers relaunch the recorded build instead of downgrading.
 * Their parser drops dispatched; their completed-stop path loses activeAppVersion protection. */
export function miodDecommissionJournal(
  transaction: MiodDecommissionTransaction
): MiodDecommissionJournal {
  const { phase, request, ...rest } = transaction
  return phase === 'prepared' || !request
    ? { ...rest, phase: 'prepared', request: null }
    : { ...rest, phase: 'prepared', request: null, dispatched: { phase, request } }
}

export function miodDecommissionTransactionDefect(
  transaction: MiodDecommissionTransaction
): string | null {
  if (transaction.recordBefore.active !== transaction.activeVersion) {
    return 'decommission version does not match recordBefore'
  }
  if (
    serializeMiodActivationRecord(transaction.recordAfter) !==
    serializeMiodActivationRecord(withDeactivatedVersion(transaction.recordBefore))
  ) {
    return 'recordAfter is not the deactivated recordBefore'
  }
  if (transaction.request && transaction.request.version !== transaction.activeVersion) {
    return 'stop request names another version'
  }
  return null
}

export function planMiodDecommissionRecovery(
  transaction: MiodDecommissionTransaction,
  committed: boolean
): MiodDecommissionRecoveryPlan {
  if (committed) {
    return { action: 'confirm-decommissioned', version: transaction.activeVersion, record: null }
  }
  if (transaction.phase === 'process-exited') {
    return {
      action: 'confirm-decommissioned',
      version: transaction.activeVersion,
      record: committedMiodDecommissionRecord(transaction)
    }
  }
  if (transaction.phase === 'stop-dispatched' && transaction.request) {
    return {
      action: 'resume-stop',
      request: transaction.request,
      record: committedMiodDecommissionRecord(transaction)
    }
  }
  return { action: 'keep-serving', version: transaction.activeVersion }
}

/** Preserve advisory fields alongside the journaled recordAfter. */
export function committedMiodDecommissionRecord(
  transaction: MiodDecommissionTransaction
): MiodActivationRecord {
  return withDeactivatedVersionCommitted(transaction.recordBefore)
}
