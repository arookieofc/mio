import {
  miodLaunchSshSessionProbeCommand,
  parseMiodLaunchSshSession,
  recordsMiodLaunchSshSession,
  type MiodLaunchSshSession
} from '../install/miod-launch-ssh-session'
import './miod-managed-lifecycle'
import {
  managedMiodInstallDir,
  requireManagedMiodEnvironment,
  requireManagedMiodInfrastructure
} from './miod-managed-runtime-context'
import { resolveMiodRemoteContext } from '../install/miod-remote-context'

import './miod-managed-tunnel'
import './miod-managed-wake'
import '../activation/miod-recovery-slot'
import { execMiodRemote } from '../install/miod-remote-runtime-control'
import './miod-terminal-census-client'
import '../activation/miod-fenced-stop'
import './miod-idle-restart-stop'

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
