// CLI entry for `mio serve reset-identity`; plain Node, loaded from the packaged CLI.
import { access } from 'node:fs/promises'
import { acquireMiodInstanceLock } from '../instance-lock/miod-instance-lock'
import { MiodInstanceLockError } from '../instance-lock/miod-data-root-privacy'
import {
  HostIdentityRotationNotStartedError,
  rotateHostIdentity
} from '../../runtime/host-instance-identity'

export type HostIdentityResetResult =
  | { status: 'reset' }
  | { status: 'missing' }
  | { status: 'running'; message: string }
  /** Nothing changed on disk. */
  | { status: 'failed'; message: string }
  /** The next Mio start finishes the rotation before it serves pairing. */
  | { status: 'incomplete'; message: string }

const RUNNING_LOCK_CODES: ReadonlySet<string> = new Set([
  'miod_instance_lock_held',
  'miod_instance_lock_holder_unverifiable'
])

/** Holds the profile lock so no running Mio reads or rewrites the files mid-rotation. */
export async function resetHostIdentityUnderLock(
  userDataPath: string
): Promise<HostIdentityResetResult> {
  const exists = await access(userDataPath).then(
    () => true,
    () => false
  )
  if (!exists) {
    return { status: 'missing' }
  }
  let lock: ReturnType<typeof acquireMiodInstanceLock>
  try {
    // The path may be a desktop profile, whose permissions a reset must not change.
    lock = acquireMiodInstanceLock(userDataPath, { enforcePrivateDataRoot: false })
  } catch (error) {
    // Other lock errors (an unusable or shared data root) carry their own guidance.
    if (error instanceof MiodInstanceLockError && RUNNING_LOCK_CODES.has(error.code)) {
      return { status: 'running', message: error.message }
    }
    throw error
  }
  try {
    rotateHostIdentity(userDataPath)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return error instanceof HostIdentityRotationNotStartedError
      ? { status: 'failed', message }
      : { status: 'incomplete', message }
  } finally {
    // A reset is not a run; the next start must still report a crash that preceded it.
    lock.release({ keepUnexpectedExit: true })
  }
  return { status: 'reset' }
}
