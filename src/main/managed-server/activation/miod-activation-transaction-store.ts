import {
  miodActivationTransactionPath,
  parseMiodActivationTransaction,
  serializeMiodActivationTransaction,
  type MiodActivationTransaction
} from './miod-activation-transaction'
import {
  readBoundedMiodRemoteRecord,
  writeAtomicMiodRemoteRecord
} from '../install/miod-remote-record-file'
import type { MiodRemoteExecTarget } from '../install/miod-remote-runtime-control'
import { currentMiodFence } from './miod-activation-fence-scope'

const MIOD_ACTIVATION_TRANSACTION_MAX_BYTES = 64 * 1024

type MiodActivationTransactionStoreOptions = MiodRemoteExecTarget & { remoteHome: string }

/** Only verified absence returns null; unreadable journals retain the fence. */
export async function readMiodActivationTransaction(
  options: MiodActivationTransactionStoreOptions
): Promise<MiodActivationTransaction | null> {
  const read = await readBoundedMiodRemoteRecord(
    options,
    miodActivationTransactionPath(options.host, options.remoteHome),
    MIOD_ACTIVATION_TRANSACTION_MAX_BYTES
  )
  const parsed = parseMiodActivationTransaction(read.state === 'present' ? read.raw : null)
  if (parsed.state === 'unreadable') {
    throw new Error(`Cannot read this host's miod activation transaction: ${parsed.reason}`)
  }
  return parsed.state === 'ok' ? parsed.transaction : null
}

/** Stamp each write with its fence generation so release cannot delete another holder's journal. */
export function writeMiodActivationTransaction(
  options: MiodActivationTransactionStoreOptions,
  transaction: MiodActivationTransaction
): Promise<void> {
  const fenceToken = currentMiodFence()?.token
  return writeAtomicMiodRemoteRecord(
    options,
    miodActivationTransactionPath(options.host, options.remoteHome),
    serializeMiodActivationTransaction(fenceToken ? { ...transaction, fenceToken } : transaction)
  )
}
