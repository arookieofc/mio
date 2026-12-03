import { wslDistroHolderKey } from '../discovery/wsl-distro-holder-record'

const WSL_MIOD_ENVIRONMENT_ID_PREFIX = 'wsl:'

/** Every registered WSL host's environment id. */
export function defaultWslMiodEnvironmentId(distro: string): string {
  return `${WSL_MIOD_ENVIRONMENT_ID_PREFIX}${wslDistroHolderKey(distro)}`
}

/** Synchronous, for callers that only hold an environment id. */
export function isWslMiodEnvironmentId(environmentId: string): boolean {
  return environmentId.startsWith(WSL_MIOD_ENVIRONMENT_ID_PREFIX)
}
