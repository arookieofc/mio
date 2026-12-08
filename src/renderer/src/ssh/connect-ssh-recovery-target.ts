import type {
  SshConnectionState,
  SshConnectionStatus
} from '../../../shared/remote-runtime/ssh/ssh-types'
import {
  connectRuntimeEnvironmentSshTarget,
  resyncRuntimeEnvironmentSshTargets
} from '@/runtime/hosts/ssh/runtime-environment-ssh-state'
import { useAppStore } from '@/store/index'
import { toastSshConnectFailure } from './ssh-connect-failure-toast'
import { isSshConnectInFlight, trackSshConnect } from './ssh-connect-in-flight'
import { SSH_RECONNECT_UI_TIMEOUT_MS, withUiConnectTimeout } from './ssh-connect-ui-timeout'
import { isConnectingSshStatus } from './ssh-connection-recoverability'

async function resyncLocalSshTargets(): Promise<void> {
  const targets = await window.api.ssh.listTargets()
  useAppStore.getState().setSshTargetsMetadata(targets)
  const removedLabels = await window.api.ssh.listRemovedTargetLabels()
  useAppStore.getState().setRemovedSshTargetLabels(removedLabels)
}

export async function connectSshRecoveryTarget({
  targetId,
  status,
  sshOwnerEnvironmentId,
  publishState,
  failureMessage
}: {
  targetId: string
  status: SshConnectionStatus | null
  sshOwnerEnvironmentId: string | null
  publishState: (targetId: string, state: SshConnectionState) => void
  failureMessage: () => string
}): Promise<void> {
  if (isSshConnectInFlight(targetId) || isConnectingSshStatus(status)) {
    return
  }
  try {
    if (sshOwnerEnvironmentId) {
      await trackSshConnect(
        targetId,
        connectRuntimeEnvironmentSshTarget(sshOwnerEnvironmentId, targetId)
      )
    } else {
      // Keep the backend request tracked after the UI times out to avoid duplicate credential prompts.
      const state = await withUiConnectTimeout(
        trackSshConnect(targetId, window.api.ssh.connect({ targetId })),
        SSH_RECONNECT_UI_TIMEOUT_MS
      )
      if (state) {
        // Deferred terminals can reattach before the state-change IPC arrives.
        publishState(targetId, state)
      }
    }
  } catch (error) {
    toastSshConnectFailure(targetId, error, failureMessage(), sshOwnerEnvironmentId)
    const resync = sshOwnerEnvironmentId
      ? resyncRuntimeEnvironmentSshTargets(sshOwnerEnvironmentId)
      : resyncLocalSshTargets()
    void resync.catch(() => {})
  }
}
