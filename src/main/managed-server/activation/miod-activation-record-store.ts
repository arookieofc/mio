// Unreadable activation records must fail closed; treating them as absent could overwrite a live install and its rollback target.
import type { MiodHostTransport } from '../install/miod-host-transport'
import { RELAY_REMOTE_DIR } from '../install/remote-install-root'
import {
  MIOD_ACTIVATION_FILENAME,
  emptyMiodActivationRecord,
  parseMiodActivationRecord,
  serializeMiodActivationRecord,
  type MiodActivationReadResult,
  type MiodActivationRecord
} from './miod-activation-record'
import { joinRemotePath, type RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'
import {
  readBoundedMiodRemoteRecord,
  writeAtomicMiodRemoteRecord
} from '../install/miod-remote-record-file'

const MIOD_ACTIVATION_RECORD_MAX_BYTES = 64 * 1024

type ActivationRecordTarget = {
  conn: MiodHostTransport
  host: RemoteHostPlatform
  remoteHome: string
  signal?: AbortSignal
}

export function miodActivationPath(host: RemoteHostPlatform, remoteHome: string): string {
  return joinRemotePath(host, remoteHome, RELAY_REMOTE_DIR, MIOD_ACTIVATION_FILENAME)
}

async function readActivationRecordState(
  options: ActivationRecordTarget
): Promise<MiodActivationReadResult> {
  const read = await readBoundedMiodRemoteRecord(
    options,
    miodActivationPath(options.host, options.remoteHome),
    MIOD_ACTIVATION_RECORD_MAX_BYTES
  )
  return read.state === 'absent' ? read : parseMiodActivationRecord(read.raw)
}

export async function readMiodActivationRecord(
  options: ActivationRecordTarget
): Promise<MiodActivationRecord> {
  const parsed = await readActivationRecordState(options)
  if (parsed.state === 'ok') {
    return parsed.record
  }
  if (parsed.state === 'unreadable') {
    throw new Error(`Cannot read this host's miod activation record: ${parsed.reason}`)
  }
  return emptyMiodActivationRecord()
}

/** Refuse replacement of unreadable records, including schemas written by newer clients. */
export async function writeMiodActivationRecord(
  options: ActivationRecordTarget,
  record: MiodActivationRecord
): Promise<void> {
  const existing = await readActivationRecordState(options)
  if (existing.state === 'unreadable') {
    throw new Error(`Refusing to overwrite this host's miod activation record: ${existing.reason}`)
  }
  await writeAtomicMiodRemoteRecord(
    options,
    miodActivationPath(options.host, options.remoteHome),
    serializeMiodActivationRecord(record)
  )
}
