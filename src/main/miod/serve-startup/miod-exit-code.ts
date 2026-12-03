import { MiodBindAddressError } from '../../../shared/remote-runtime/miod-lifecycle/miod-bind-address'
import { MiodBundledRuntimeError } from '../runtime-launch/miod-bundled-runtime'
import { MiodInstanceLockError } from '../instance-lock/miod-data-root-privacy'
import { ProfileStateAccessError } from '../../persistence/profile-state/access/profile-state-access-error'
import { MIOD_EXIT_CONFIGURATION } from './miod-configuration-exit'
import { SINGLE_INSTANCE_ALREADY_RUNNING_EXIT_CODE } from '../../../shared/app-lifecycle/launch/single-instance-exit-code'
import { MIOD_EXIT_TERMINALS_NOT_DURABLE } from '../../../shared/remote-runtime/serve-supervisor/serve-supervised-terminal-durability'
import { MiodTerminalsNotDurableError } from './miod-serve-supervision'

export const MIOD_EXIT_FAILED = 1

export function resolveMiodExitCode(error: unknown): number {
  // Supervisors wait for an existing holder instead of abandoning the host.
  if (
    error instanceof MiodInstanceLockError &&
    error.code === 'miod_instance_lock_holder_unverifiable'
  ) {
    return SINGLE_INSTANCE_ALREADY_RUNNING_EXIT_CODE
  }
  if (error instanceof MiodTerminalsNotDurableError) {
    return MIOD_EXIT_TERMINALS_NOT_DURABLE
  }
  return error instanceof MiodInstanceLockError ||
    error instanceof MiodBindAddressError ||
    error instanceof MiodBundledRuntimeError ||
    error instanceof ProfileStateAccessError
    ? MIOD_EXIT_CONFIGURATION
    : MIOD_EXIT_FAILED
}
