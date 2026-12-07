import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import type {
  SshConnectionState,
  SshTarget,
  SshTargetAddResult
} from '../../../../../shared/remote-runtime/ssh/ssh-types'
import type { FilesystemPathFlavor } from '../../../../../shared/file-access/filesystem-path-flavor'
import { hasRuntimeRpcErrorCode } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import {
  SSH_EDITABLE_TARGET_FIELDS,
  type SshEditableTargetInput
} from '../../../../../shared/remote-runtime/ssh/ssh-target-management'
import { translate } from '@/i18n/i18n'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'
import { noopUnsubscribe } from '../web-storage'
import { webSshEventFanout } from './web-ssh-events'

/** Exposes paired-runtime SSH target management and connection controls to the renderer preload. */
export function createSshApi(): NonNullable<Partial<PreloadApi>['ssh']> {
  // Why: SSH hosts live on the paired server; management routes through its target-management
  // RPCs instead of rejecting outright. Only the RPC's editable fields cross the wire — secret
  // and host-owned keys never leave this client.
  const pickEditableFields = (source: Partial<SshTarget>): SshEditableTargetInput => {
    const input: Record<string, unknown> = {}
    for (const field of SSH_EDITABLE_TARGET_FIELDS) {
      if (source[field] !== undefined) {
        input[field] = source[field]
      }
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: input only carries keys of SshEditableTargetInput, whitelisted above.
    return input as SshEditableTargetInput
  }
  return {
    // Paired host owns SSH; route target management and state through its runtime RPCs (STA-1468).
    listTargets: async () => {
      if (!requireActiveEnvironmentOrNull()) {
        return []
      }
      // Editable targets carry the full connection fields the settings form needs; summaries
      // alone would blank every edit; wire shape matches SshTarget's optional-field layout.
      const { targets } = await callRuntimeResult<{ targets: SshTarget[] }>(
        'ssh.listEditableTargets'
      )
      return targets
    },
    listRemovedTargetLabels: async () => {
      if (!requireActiveEnvironmentOrNull()) {
        return {}
      }
      const { labels } = await callRuntimeResult<{ labels: Record<string, string> }>(
        'ssh.listRemovedTargetLabels'
      )
      return labels
    },
    addTarget: async ({ target }) => {
      const result = await callRuntimeResult<{
        target: SshTarget
        repoReadoptions: SshTargetAddResult['repoReadoptions']
      }>('ssh.addTarget', {
        target: pickEditableFields(target)
      })
      return {
        target: result.target,
        repoReadoptions: result.repoReadoptions
      }
    },
    updateTarget: async ({ id, updates }) => {
      // Replace semantics on the server clear omitted optional fields, matching the desktop edit flow.
      const { target } = await callRuntimeResult<{ target: SshTarget }>('ssh.updateTarget', {
        targetId: id,
        target: pickEditableFields(updates)
      })
      return target
    },
    removeTarget: async ({ id }) => {
      await callRuntimeResult('ssh.removeTarget', { targetId: id })
    },
    importConfig: async (args) => {
      const result = await callRuntimeResult<{
        targets: SshTarget[]
        repoReadoptions: SshTargetAddResult['repoReadoptions']
      }>('ssh.importConfig', args?.reAdopt === undefined ? {} : { reAdopt: args.reAdopt })
      return result
    },
    listConfigHosts: async (args) =>
      callRuntimeResult<{
        hosts: {
          alias: string
          hostname: string
          port: number
          username: string
          identityFile?: string
          proxyCommand?: string
          jumpHost?: string
          alreadyInMio: boolean
          previouslyRemoved?: boolean
        }[]
        totalHostCount: number
        newHostCount: number
        matchCount: number
        hasMore: boolean
      }>('ssh.listConfigHosts', args ?? {}),
    resolveConfigHost: async ({ alias }) => {
      const { resolution } = await callRuntimeResult<{
        resolution: {
          alias: string
          hostname: string
          port: number
          username: string
          identityFiles: string[]
          identityAgent?: string
          identitiesOnly: boolean
          forwardAgent: boolean
          gssapiAuthentication?: boolean
          proxyCommand?: string
          proxyUseFdpass: boolean
          jumpHost?: string
        } | null
      }>('ssh.resolveConfigHost', { alias })
      return resolution
    },
    connect: async (args) => {
      const { state } = await callRuntimeResult<{ state: SshConnectionState | null }>(
        'ssh.connect',
        { targetId: args.targetId, automatic: args.automatic }
      )
      return state
    },
    disconnect: async ({ targetId }) => {
      if (!requireActiveEnvironmentOrNull()) {
        return
      }
      try {
        await callRuntimeResult<{ disconnected: boolean }>('ssh.disconnect', { targetId })
      } catch (error) {
        if (!hasRuntimeRpcErrorCode(error, 'method_not_found')) {
          throw error
        }
      }
    },
    getState: async (args) => {
      if (!requireActiveEnvironmentOrNull()) {
        return null
      }
      const { state } = await callRuntimeResult<{ state: SshConnectionState | null }>(
        'ssh.getState',
        { targetId: args.targetId }
      )
      return state
    },
    needsPassphrasePrompt: async ({ targetId }) => {
      if (!requireActiveEnvironmentOrNull()) {
        return false
      }
      const { needsPrompt } = await callRuntimeResult<{ needsPrompt: boolean }>(
        'ssh.needsPassphrasePrompt',
        { targetId }
      )
      return needsPrompt
    },
    testConnection: async ({ targetId }) => {
      try {
        // Why 135s: interactive auth waits out the server's 120s credential timeout before failing.
        return await callRuntimeResult<{
          success: boolean
          error?: string
          state?: SshConnectionState
        }>('ssh.testConnection', { targetId }, 135_000)
      } catch (error) {
        if (!hasRuntimeRpcErrorCode(error, 'method_not_found')) {
          throw error
        }
        return {
          success: false,
          error: translate(
            'auto.web.web.preload.api.sshTestNeedsNewerServer',
            'Update this Mio server to test SSH connections from here.'
          )
        }
      }
    },
    onStateChanged: (callback) => webSshEventFanout.onStateChanged(callback),
    onTargetRemoved: (callback) => webSshEventFanout.onTargetRemoved(callback),
    addPortForward: () =>
      Promise.reject(new Error('SSH port forwarding is unavailable in the web client.')),
    updatePortForward: () =>
      Promise.reject(new Error('SSH port forwarding is unavailable in the web client.')),
    removePortForward: () => Promise.resolve(null),
    listPortForwards: () => Promise.resolve([]),
    listUnrestoredPortForwards: () => Promise.resolve([]),
    removeSavedPortForward: () => Promise.resolve(),
    listDetectedPorts: () => Promise.resolve([]),
    onPortForwardsChanged: () => noopUnsubscribe,
    onDetectedPortsChanged: () => noopUnsubscribe,
    browseDir: async ({ targetId, dirPath }) =>
      callRuntimeResult<{
        entries: { name: string; isDirectory: boolean }[]
        resolvedPath: string
        pathFlavor: FilesystemPathFlavor
      }>('ssh.browseDir', { targetId, dirPath }, 20_000),
    onCredentialRequest: (callback) => webSshEventFanout.onCredentialRequest(callback),
    onCredentialResolved: (callback) => webSshEventFanout.onCredentialResolved(callback),
    submitCredential: async ({ requestId, value }) => {
      // Whether or not the id was still open, the answering dialog drops its copy itself;
      // every other client clears through the resolved event the bridge publishes.
      await callRuntimeResult('ssh.submitCredential', { requestId, value })
    }
  }
}
