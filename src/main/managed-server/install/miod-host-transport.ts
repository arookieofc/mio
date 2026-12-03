import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { WslMiodHostTarget } from '../../wsl/miod/wsl-miod-host-target'
import type { RemoteInstallTransport } from './remote-install-transport'
import type { MiodLaunchDetach } from './miod-remote-launch'

/** Only id/label have the same meaning across host kinds. */
export type MiodHostTarget = SshTarget | WslMiodHostTarget

export function isWslMiodHostTarget(target: MiodHostTarget): target is WslMiodHostTarget {
  return 'kind' in target && target.kind === 'wsl'
}

export type MiodHostTransport = RemoteInstallTransport & {
  getTarget(): MiodHostTarget
  /** Absent on SSH, which detaches with nohup. */
  readonly miodLaunchDetach?: MiodLaunchDetach
  /** Pass client-only host facts at launch; SSH adds none. */
  readonly miodLaunchEnv?: (launch: MiodLaunchEnvRequest) => Promise<readonly MiodLaunchEnvEntry[]>
  /** WSL only: a transport whose every host command first runs the POSIX `fence` statement. */
  readonly withCommandFence?: (fence: string) => MiodHostTransport
}

/** The slot being launched; entries only its own build understands must check the version. */
export type MiodLaunchEnvRequest = { readonly fullVersion: string }

/** `keep-existing` applies the value only when the launching shell has none, so a user's own setting wins. */
export type MiodLaunchEnvEntry = readonly [name: string, value: string, mode?: 'keep-existing']
