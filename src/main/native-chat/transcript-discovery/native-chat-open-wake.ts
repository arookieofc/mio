import { toWindowsWslPath } from '../../../shared/file-access/wsl-paths'
import { blockedWslDistroForPath, runAsWslUserAct } from '../../wsl/filesystem/wsl-unc-access-gate'
import { wslGatedAccess } from '../transcript-filesystem/wsl-transcript-fs-access'
import { WSL_TRANSCRIPT_RUNNING_LEASE_MS } from '../transcript-filesystem/wsl-transcript-running-admission'

/**
 * Opening or paging a chat is a user act: start its stopped distro so the gated transcript reads
 * that follow can run (E9). Later watch and poll reads stay background and never start it.
 */
export async function wakeNativeChatTranscriptDistro(distro: string | null): Promise<void> {
  if (
    !distro ||
    !(await blockedWslDistroForPath('', distro, { leaseMs: WSL_TRANSCRIPT_RUNNING_LEASE_MS }))
  ) {
    return
  }
  // The read that follows reports any failure; this touch only has to start the distro.
  await runAsWslUserAct(distro, () => wslGatedAccess(toWindowsWslPath('/', distro), 'exact')).catch(
    () => {}
  )
}
