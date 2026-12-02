/**
 * Lets a WSL distro stop once its miod idle-stops with nothing left to keep (R40). The desktop's
 * holder keeps the distro up; it reads this request and ends after miod's pid exits.
 */
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { MIOD_WSL_HOLDER_RELEASE_FILENAME } from '../../../shared/remote-runtime/miod-lifecycle/miod-idle-exit'
import { writeSecureFile } from '../../../shared/secure-storage/secure-file'
import { MIOD_WSL_HOST_ENV } from '../../../shared/remote-runtime/serve-supervisor/miod-server-launch-env'
import type { MiodDaemonRetirement } from '../daemon/miod-daemon-retirement'

export function miodWslHolderReleasePath(userDataPath: string): string {
  return join(userDataPath, MIOD_WSL_HOLDER_RELEASE_FILENAME)
}

/**
 * Only a WSL-host launch has a holder, and only a daemon that proved itself empty and left shows
 * no terminal would die with the distro. Why the launch marker: a setsid'd miod may lack WSL_DISTRO_NAME.
 */
export function idleStopMayReleaseWslHolder(
  env: NodeJS.ProcessEnv,
  daemon: MiodDaemonRetirement
): boolean {
  return env[MIOD_WSL_HOST_ENV] === '1' && daemon.retirement === 'retired'
}

export function requestMiodWslHolderRelease(userDataPath: string, pid = process.pid): void {
  writeSecureFile(miodWslHolderReleasePath(userDataPath), `${pid}\n`)
}

/**
 * A starting miod may be given work, so any earlier request no longer stands. WSL-host launches
 * only; never throws, so a locked or unwritable data root cannot fail a start or a stop.
 */
export function withdrawMiodWslHolderRelease(
  userDataPath: string,
  env: NodeJS.ProcessEnv = process.env
): void {
  if (env[MIOD_WSL_HOST_ENV] !== '1') {
    return
  }
  try {
    rmSync(miodWslHolderReleasePath(userDataPath), { force: true })
  } catch (error) {
    console.error('[miod] could not withdraw the WSL holder release request:', error)
  }
}
