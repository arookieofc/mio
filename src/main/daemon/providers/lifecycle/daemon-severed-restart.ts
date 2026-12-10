/** Reverify the displayed incarnation before restarting, since every hosted process will end. */
import { getDaemonRuntimeDir } from '../../launch/daemon-launch-paths'
import { readDaemonPidRecordAsync } from '../../endpoint/identity/daemon-endpoint-incarnation'
import {
  inspectDaemonHostImage,
  type DaemonHostImageInspection
} from '../../executable-host/linux/daemon-host-image'
import {
  clearSeveredDaemon,
  getSeveredDaemon,
  isSameIncarnation,
  type SeveredDaemonController,
  type SeveredDaemonIncarnation,
  type SeveredDaemonRestartResult
} from './daemon-host-image-state'
import { getCurrentDaemonAdapter } from './daemon-provider-routing'
import { restartDaemon } from './daemon-provider-restart'
import { getDaemonProvider } from './daemon-provider-state'
import { DegradedDaemonPtyProvider } from '../routing/degraded-daemon-pty-provider'
import { getDaemonPidPath } from '../../launch/daemon-spawner'

type Dependencies = {
  inspect: () => DaemonHostImageInspection | Promise<DaemonHostImageInspection>
  restart: (expectedDaemonPid: number) => Promise<{ killedCount: number }>
  /** Chat relays the daemon owns end with it too, so they count beside its sessions. */
  listSessions: () => Promise<{ sessions: { isAlive: boolean }[]; liveRelays: number }>
  /** Include local quarantine fallbacks in the restart impact count. */
  countFallbackSessions: () => number
}

const defaultDependencies: Dependencies = {
  inspect: async () =>
    inspectDaemonHostImage(await readDaemonPidRecordAsync(getDaemonPidPath(getDaemonRuntimeDir()))),
  restart: (expectedDaemonPid) => restartDaemon({ expectedDaemonPid }),
  listSessions: async () => {
    const provider = getDaemonProvider()
    return provider
      ? getCurrentDaemonAdapter(provider).listSessionsAndRelays()
      : { sessions: [], liveRelays: 0 }
  },
  countFallbackSessions: () => {
    const provider = getDaemonProvider()
    return provider instanceof DegradedDaemonPtyProvider
      ? provider.getSessionIdsRoutedTo('fallback').length
      : 0
  }
}

export function createSeveredDaemonController(
  dependencies: Dependencies = defaultDependencies
): SeveredDaemonController {
  return {
    countLiveSessions: async () => {
      try {
        const { sessions, liveRelays } = await dependencies.listSessions()
        const daemonSessions = sessions.filter((session) => session.isAlive).length
        return daemonSessions + liveRelays + dependencies.countFallbackSessions()
      } catch {
        return null
      }
    },
    restart: async (expected) => restartVerifiedSeveredDaemon(expected, dependencies)
  }
}

async function restartVerifiedSeveredDaemon(
  expected: SeveredDaemonIncarnation,
  dependencies: Dependencies
): Promise<SeveredDaemonRestartResult> {
  const current = await dependencies.inspect()
  if (current.verdict === 'unknown') {
    return { status: 'refused', reason: 'unverifiable' }
  }
  if (
    current.pid === null ||
    !current.linuxStartTicks ||
    !current.bootId ||
    !isSameIncarnation(
      { pid: current.pid, linuxStartTicks: current.linuxStartTicks, bootId: current.bootId },
      expected
    )
  ) {
    clearSeveredDaemon()
    return { status: 'refused', reason: 'replaced' }
  }
  const { killedCount } = await dependencies.restart(expected.pid)
  clearSeveredDaemon()
  return { status: 'restarted', killedCount }
}

export async function hasSeveredDaemonBeenReplaced(
  pidPath: string,
  inspect: (
    pidPath: string
  ) => DaemonHostImageInspection | Promise<DaemonHostImageInspection> = async (path) =>
    inspectDaemonHostImage(await readDaemonPidRecordAsync(path))
): Promise<boolean> {
  const severed = getSeveredDaemon()
  if (!severed) {
    return true
  }
  const current = await inspect(pidPath)
  if (
    current.verdict === 'unknown' ||
    current.verdict === 'severed' ||
    current.pid === null ||
    !current.linuxStartTicks ||
    !current.bootId ||
    isSameIncarnation(
      { pid: current.pid, linuxStartTicks: current.linuxStartTicks, bootId: current.bootId },
      severed
    )
  ) {
    return false
  }
  clearSeveredDaemon()
  return true
}
