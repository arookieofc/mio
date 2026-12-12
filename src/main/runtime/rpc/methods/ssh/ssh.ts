import {
  connectRegisteredSshTarget,
  disconnectRegisteredSshTarget,
  getRegisteredSshState,
  getRegisteredSshTargetMutations,
  getSshConnectionManager,
  listRegisteredRemovedSshTargetLabels,
  listRegisteredSshTargets,
  SshTargetManagementUnservedError
} from '../../../../ssh/targets/ssh-target-registry'
import { createSshDirectory } from '../../../../ssh/filesystem/ssh-create-directory'
import { browseSshDirectory } from '../../../../ssh/filesystem/ssh-remote-directory-browse'
import { submitSshRuntimeCredential } from '../../../../ssh/ssh-runtime-credential-bridge'
import { defineMethod } from '../../core'
import {
  getPublicSshError,
  getPublicSshState
} from '../../../hosts/platform-probe/public-ssh-state'
import type { SshTargetSummary } from '../../../../../shared/remote-runtime/ssh/ssh-types'
import {
  SshBrowseDir,
  SshCreateDir,
  SshConnect,
  SshCredentialSubmit,
  SshTarget,
  SshTargetAdd,
  SshTargetUpdate
} from '../../../../../shared/rpc-contract/ssh/ssh-params'
import { SSH_LEGACY_RELAY_BRIDGE_METHODS } from '../../../../ipc/pty/runtime/kill'
import { SSH_NEEDS_PASSPHRASE_METHODS } from '../ssh-needs-passphrase'
import { SSH_CONFIG_MANAGEMENT_METHODS } from './ssh-config-management'
import { SSH_PORT_FORWARD_METHODS } from './ssh-port-forward-methods'
import {
  pickSshEditableFields,
  toSshEditableTarget,
  toSshTargetSummary,
  withExplicitRemoteCliControl
} from './ssh-editable-target'

function listRegisteredSshTargetSummaries(): SshTargetSummary[] {
  return listRegisteredSshTargets().map(toSshTargetSummary)
}

export const SSH_METHODS = [
  defineMethod({
    name: 'ssh.getState',
    permission: 'workspace',
    params: SshTarget,
    handler: (params) => ({
      state: getPublicSshState(getRegisteredSshState(params.targetId) ?? null)
    })
  }),
  defineMethod({
    name: 'ssh.connect',
    permission: 'host-admin',
    params: SshConnect,
    handler: async (params) => {
      try {
        const state = await connectRegisteredSshTarget(params.targetId, {
          automatic: params.automatic === true,
          deployServer: params.deployServer === true && !params.automatic
        })
        return { state: getPublicSshState(state) }
      } catch {
        const state = getRegisteredSshState(params.targetId)
        throw new Error(getPublicSshError(state?.status ?? 'error'))
      }
    }
  }),
  defineMethod({
    name: 'ssh.disconnect',
    permission: 'host-admin',
    params: SshTarget,
    handler: async (params) => {
      await disconnectRegisteredSshTarget(params.targetId)
      return { disconnected: true }
    }
  }),
  defineMethod({
    name: 'ssh.listTargets',
    permission: 'workspace',
    params: null,
    // Legacy direct calls must preserve the HUB-private secret boundary too.
    handler: () => ({ targets: listRegisteredSshTargetSummaries() })
  }),
  defineMethod({
    name: 'ssh.listTargetSummaries',
    permission: 'workspace',
    params: null,
    // Expose only display identity; SSH addresses, jump chains and credentials stay HUB-private.
    handler: () => ({ targets: listRegisteredSshTargetSummaries() })
  }),
  defineMethod({
    name: 'ssh.listRemovedTargetLabels',
    permission: 'workspace',
    params: null,
    handler: () => ({ labels: listRegisteredRemovedSshTargetLabels() })
  }),
  // Workspace callers can already edit this host's SSH config via terminals; target management grants equivalent power.
  defineMethod({
    name: 'ssh.listEditableTargets',
    permission: 'workspace',
    params: null,
    handler: () => ({ targets: listRegisteredSshTargets().map(toSshEditableTarget) })
  }),
  defineMethod({
    name: 'ssh.addTarget',
    permission: 'workspace',
    params: SshTargetAdd,
    handler: (params) => {
      const result = getRegisteredSshTargetMutations().add({
        ...withExplicitRemoteCliControl(params.target),
        source: 'manual'
      })
      return {
        target: toSshEditableTarget(result.target),
        repoReadoptions: result.repoReadoptions
      }
    }
  }),
  defineMethod({
    name: 'ssh.updateTarget',
    permission: 'workspace',
    params: SshTargetUpdate,
    handler: (params) => {
      // Replace semantics clear omitted optional fields, matching SSH settings.
      const updated = getRegisteredSshTargetMutations().update(params.targetId, {
        ...pickSshEditableFields(withExplicitRemoteCliControl(params.target)),
        source: 'manual'
      })
      if (!updated) {
        throw new Error(`SSH target not found: ${params.targetId}`)
      }
      return { target: toSshEditableTarget(updated) }
    }
  }),
  defineMethod({
    name: 'ssh.removeTarget',
    permission: 'workspace',
    params: SshTarget,
    handler: async (params, { runtime }) => {
      await getRegisteredSshTargetMutations().remove(params.targetId)
      // Paired clients mirror removal locally; the desktop window hears it through its own IPC.
      runtime.notifySshTargetRemoved(params.targetId)
      return { removed: true }
    }
  }),
  // Relay-era panes an older Mio still runs stay drivable for paired clients.
  ...SSH_LEGACY_RELAY_BRIDGE_METHODS,
  defineMethod({
    name: 'ssh.browseDir',
    permission: 'workspace',
    params: SshBrowseDir,
    handler: async (params) => {
      const manager = getSshConnectionManager()
      if (!manager) {
        throw new SshTargetManagementUnservedError()
      }
      const listing = await browseSshDirectory(manager, params.targetId, params.dirPath)
      return { ...listing, canCreateDirectory: true }
    }
  }),
  defineMethod({
    name: 'ssh.createDir',
    permission: 'workspace',
    params: SshCreateDir,
    handler: (params) => createSshDirectory(getSshConnectionManager(), params)
  }),
  // Config sync and connection tests live in their own module; ssh.ts stays under the lint cap.
  ...SSH_CONFIG_MANAGEMENT_METHODS,
  defineMethod({
    name: 'ssh.submitCredential',
    permission: 'workspace',
    params: SshCredentialSubmit,
    handler: (params) => {
      // A settled or expired id answers false; the client then drops its stale copy of the prompt.
      return { accepted: submitSshRuntimeCredential(params.requestId, params.value) }
    }
  }),
  // Desktop answers over IPC; paired clients ask the runtime instead.
  ...SSH_NEEDS_PASSPHRASE_METHODS,
  ...SSH_PORT_FORWARD_METHODS
]
