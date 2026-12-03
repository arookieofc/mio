import { createHash } from 'node:crypto'
import { lstatSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { readNodeFileSyncWithinLimit } from '../../../../shared/file-content/node-bounded-file-reader'
import {
  MIOD_MANAGED_STOP_REQUEST_MAX_BYTES,
  MIOD_MANAGED_STOP_REQUEST_PREFIX,
  MiodManagedStopRequestSchema,
  type MiodManagedStopContext,
  type MiodManagedStopInstance,
  type MiodManagedStopRequest
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'
import {
  readMiodInstanceLockRecord,
  type MiodLockRecord
} from '../../instance-lock/miod-instance-lock-record'

/** Nonce-scoped paths prevent requests from addressing a previous instance. */
export function miodManagedStopRequestPath(instance: MiodManagedStopInstance): string {
  const digest = createHash('sha256').update(instance.nonce).digest('hex')
  return join(dirname(instance.lockPath), `${MIOD_MANAGED_STOP_REQUEST_PREFIX}.${digest}`)
}

export function readMiodManagedStopRequest(path: string): MiodManagedStopRequest {
  if (!lstatSync(path).isFile()) {
    throw new Error('miod_managed_stop_request_not_regular_file')
  }
  const { buffer } = readNodeFileSyncWithinLimit(path, MIOD_MANAGED_STOP_REQUEST_MAX_BYTES)
  return MiodManagedStopRequestSchema.parse(JSON.parse(buffer.toString('utf8')))
}

function sameMiodManagedStopInstance(
  left: MiodManagedStopInstance,
  right: Pick<MiodManagedStopInstance, 'pid' | 'startedAtMs' | 'nonce'>
): boolean {
  return (
    left.pid === right.pid && left.startedAtMs === right.startedAtMs && left.nonce === right.nonce
  )
}

export function miodInstanceLockNames(instance: MiodManagedStopInstance): boolean {
  return readMiodInstanceLockNaming(instance) !== null
}

export function readMiodInstanceLockNaming(
  instance: MiodManagedStopInstance
): MiodLockRecord | null {
  if (!lstatSync(instance.lockPath).isFile()) {
    return null
  }
  const record = readMiodInstanceLockRecord(instance.lockPath)
  return record !== null && sameMiodManagedStopInstance(instance, record) ? record : null
}

export function validateMiodManagedStopRequest(
  context: MiodManagedStopContext,
  requestPath: string
): MiodManagedStopRequest {
  const request = readMiodManagedStopRequest(requestPath)
  if (
    request.version !== context.version ||
    request.runtimeId !== context.runtimeId ||
    // Windows clients and servers may use different separators for the same lock.
    resolve(request.instance.lockPath) !== resolve(context.instance.lockPath) ||
    !sameMiodManagedStopInstance(request.instance, context.instance)
  ) {
    throw new Error('miod_managed_stop_request_identity_mismatch')
  }
  if (!miodInstanceLockNames(context.instance)) {
    throw new Error('miod_managed_stop_instance_lock_changed')
  }
  return request
}
