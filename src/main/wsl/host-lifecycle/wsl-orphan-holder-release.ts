/** Which recorded `wsl.exe` holders an Mio launch keeps, and releasing the rest (E11). */

import { readWslHostDeployments } from '../../../shared/remote-runtime/host-store/runtime-environment-registry'
import { sameWslDistro } from './wsl-host-add-admission'

/**
 * Which holders to keep: none when hosts are off (`keepHostHolders` false); else a host's, re-read per holder so an Add
 * that lands meanwhile keeps its own. Unreadable host records keep every holder (unverifiable),
 * and a host whose Remove is pending already released its holder, so nothing re-adopts it.
 */
export function wslHolderKeepPolicy(args: {
  userDataPath: string
  keepHostHolders: boolean
  isAdding?: (distro: string) => boolean
}): (distro: string) => Promise<boolean> {
  return async (distro) => {
    if (!args.keepHostHolders) {
      return false
    }
    if (args.isAdding?.(distro)) {
      return true
    }
    try {
      const { deployments, unreadableEnvironmentIds } = await readWslHostDeployments(
        args.userDataPath
      )
      return (
        args.isAdding?.(distro) === true ||
        unreadableEnvironmentIds.size > 0 ||
        deployments.some((record) => sameWslDistro(record.distro, distro) && !record.pendingStop)
      )
    } catch (error) {
      console.warn('[wsl-hosts] Could not read WSL host records; keeping the holder:', error)
      return true
    }
  }
}
