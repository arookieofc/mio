import type { MiodManagedRestartResult } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import {
  miodLaunchSshSessionProbeCommand,
  parseMiodLaunchSshSession,
  recordsMiodLaunchSshSession,
  type MiodLaunchSshSession
} from '../install/miod-launch-ssh-session'
import { withManagedMiodLifecycle } from './miod-managed-lifecycle'
import {
  managedMiodInstallDir,
  managedMiodSlot,
  requireManagedMiodEnvironment,
  requireManagedMiodInfrastructure,
  resolveLinkedMiodContext
} from './miod-managed-runtime-context'
import { resolveMiodRemoteContext } from '../install/miod-remote-context'

import { rebuildMiodManagedTunnel } from './miod-managed-tunnel'
import { wakeStoppedManagedMiod } from './miod-managed-wake'
import { miodSlotDir } from '../activation/miod-recovery-slot'
import { execMiodRemote } from '../install/miod-remote-runtime-control'
import { collectManagedTerminalCensus } from './miod-terminal-census-client'
import { updateTerminalCounts } from '../activation/miod-fenced-stop'
import { stopIdleMiodForRestart } from './miod-idle-restart-stop'

export async function readManagedMiodLaunchSshSession(
  userDataPath: string,
  environmentId: string
): Promise<MiodLaunchSshSession> {
  const { deployment } = await requireManagedMiodEnvironment(userDataPath, environmentId)
  const { connectionManager, targetStore } = requireManagedMiodInfrastructure()
  const target = targetStore.getTarget(deployment.sshTargetId)
  // Background checks must not reconnect hosts the user left.
  const connection =
    target && connectionManager.getState(target.id)?.status === 'connected'
      ? (connectionManager.getConnection(target.id) ?? null)
      : null
  if (!target || !connection) {
    return 'unverifiable'
  }
  const context = await resolveMiodRemoteContext(target, connection)
  if (!recordsMiodLaunchSshSession(context.host)) {
    return 'not-applicable'
  }
  const active = context.activationRecord.active
  if (!active) {
    return 'not-recorded'
  }
  return parseMiodLaunchSshSession(
    await execMiodRemote(
      { conn: context.connection, host: context.host },
      miodLaunchSshSessionProbeCommand(
        context.host,
        managedMiodInstallDir(context, active),
        context.userDataDir
      )
    )
  )
}

/** Restart only without terminals: surviving daemons retain the old SSH-session attribution. */
export async function restartManagedMiodEnvironment(
  userDataPath: string,
  selector: string
): Promise<MiodManagedRestartResult> {
  return await withManagedMiodLifecycle(
    userDataPath,
    selector,
    async ({ environment, deployment }) => {
      const context = await resolveLinkedMiodContext(environment, deployment)
      if (!context.activationRecord.active) {
        return { outcome: 'not-restarted', reason: 'This host has no activated Mio server.' }
      }
      const counts = updateTerminalCounts((options) =>
        collectManagedTerminalCensus(
          userDataPath,
          environment,
          context.activationRecord,
          undefined,
          options
        )
      )
      // Reject live terminals before waiting for the host lock.
      const census = await counts.countFirst()
      if (census.liveSessions !== 0) {
        return { outcome: 'terminals-running', liveSessions: census.liveSessions }
      }
      const slot = managedMiodSlot(context, deployment.remotePort)
      const stopped = await stopIdleMiodForRestart(slot, counts)
      if (stopped.state === 'terminals-running') {
        return { outcome: 'terminals-running', liveSessions: stopped.liveSessions }
      }
      if (stopped.state === 'kept') {
        return { outcome: 'not-restarted', reason: stopped.reason }
      }
      // Wake even when daemon retirement failed: the stopped server cannot serve clients.
      const wake = await wakeStoppedManagedMiod(slot)
      if (wake.outcome !== 'started' && wake.outcome !== 'serving') {
        return {
          outcome: 'not-restarted',
          reason:
            wake.outcome === 'recovery-refused'
              ? wake.reason
              : `This host’s Mio server stopped but did not start again (${wake.outcome}); reconnect to start it.`
        }
      }
      // Restart may bind a different port than the existing forward.
      await rebuildMiodManagedTunnel(userDataPath, environment.id)
      const dir = miodSlotDir(slot, stopped.version)
      if (stopped.state === 'daemon-kept') {
        // A retained daemon keeps old attribution, so preserve the warning.
        return { outcome: 'not-restarted', reason: stopped.reason }
      }
      const session = parseMiodLaunchSshSession(
        await execMiodRemote(
          slot,
          miodLaunchSshSessionProbeCommand(slot.host, dir, slot.userDataDir)
        )
      )
      if (session === 'exited') {
        return {
          outcome: 'not-restarted',
          reason:
            'This host’s Mio server restarted, but its terminals still belong to an SSH session ' +
            'that has ended: its terminal daemon was still running, or this connection opens a ' +
            'new SSH session for each command. Turn on SSH connection reuse for this host if ' +
            'it is off, then restart again.'
        }
      }
      return { outcome: 'restarted', environmentId: environment.id }
    }
  )
}
