import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import { EMPTY_PTY_MAIN_DELIVERY_DIAGNOSTICS } from '../../../../../shared/terminal/pty/diagnostics/pty-delivery-diagnostics'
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

export function createPtyApi(): NonNullable<Partial<PreloadApi>['pty']> {
  return {
    spawn: () => Promise.reject(new Error('Local PTYs are unavailable in the web client.')),
    write: () => {},
    writeAccepted: () => Promise.resolve(false),
    resize: () => {},
    claimViewport: () => {},
    // Web clients have no local PTYs; runtime attention arrives through terminal.list.
    getTerminalAttention: () => Promise.resolve({}),
    reportGeometry: () => {},
    signal: () => {},
    // Web panes clear the host buffer via the terminal.clearBuffer runtime RPC.
    clearBuffer: () => {},
    // Likewise terminal.resetInputModes.
    resetInputModes: () => {},
    kill: () => Promise.resolve(),
    killFenced: () => Promise.resolve({ outcome: 'refused', reason: 'unsupported' }),
    // Web panes hold no local terminal, so this client never admits an Agent Sleep of one.
    sleepAdmitted: () => Promise.resolve({ admitted: false, terminalHandle: null }),
    ackColdRestore: () => {},
    // Web panes never transit main's hidden-delivery gate, so there is no drop latch.
    ackHiddenOutputRestoreApplied: () => {},
    ackData: () => {},
    onDeliveryResyncRequest: () => noopUnsubscribe,
    respondDeliveryResync: () => {},
    // Why: web terminals bypass main's delivery gate; a zero-in-flight reply keeps the watchdog idle.
    reportRendererDeliveryState: () =>
      Promise.resolve({ inFlightTotalChars: 0, inFlightPtyCount: 0, msSinceLastAck: null }),
    getPtyDataListenerCount: () => 0,
    rendererDispatcherReady: () => {},
    setActiveRendererPty: () => {},
    setRendererPtyVisible: () => {},
    setHiddenRendererPty: () => {},
    setPtyDeliveryInterest: () => {},
    // Why: remote-runtime PTYs are never hidden-gate markable, so there's no main-side responder to feed.
    publishTerminalViewAttributes: () => {},
    hasChildProcesses: () => Promise.resolve(false),
    getForegroundProcess: () => Promise.resolve(null),
    inspectProcess: () => Promise.reject(new Error('terminal_liveness_unavailable')),
    // Why: paired web panes cannot provide a local post-boundary process scan.
    confirmForegroundProcess: () => Promise.resolve(null),
    // Why: a paired client's terminals belong to the host, whose Codex settings this client does not own.
    isCodexOnSharedServer: () => Promise.resolve({ joined: false }),
    disableCodexSharedServerAutoStart: () => Promise.resolve(false),
    stopCodexSharedServer: () => Promise.resolve(false),
    openedBeforeClaudeAccounts: () => Promise.resolve(false),
    claudeDiffPanelMayAutoOpen: () => Promise.resolve(false),
    // Why: the paired host owns its daemons; this client has none to stop.
    readNewerDaemonHeldScreen: () => Promise.resolve(null),
    reopenNewerDaemonTerminals: () => Promise.resolve({ reopened: false }),
    getCwd: () => Promise.resolve('~'),
    getSize: () => Promise.resolve(null),
    listSessions: () => Promise.resolve([]),
    getAuthoritativeBufferSnapshotCapabilities: (ids) =>
      Promise.resolve(ids.map((id) => ({ id, authoritative: false }))),
    hasPty: () => Promise.resolve(null),
    // Why: no local main owns a paired client's session, so the move stays in this window.
    moveLeafToNewTab: () => Promise.resolve({ status: 'not_held' }),
    getMainBufferSnapshot: () => Promise.resolve(null),
    // Why: remote-runtime PTYs skip local main (no side-effect source); renderer byte parsing stays authoritative.
    onSideEffect: () => noopUnsubscribe,
    getSideEffectSnapshot: () => Promise.resolve(null),
    getRendererDeliveryDebugSnapshot: () =>
      Promise.resolve({
        pendingPtyCount: 0,
        pendingChars: 0,
        maxPendingCharsByPty: 0,
        rendererInFlightPtyCount: 0,
        rendererInFlightChars: 0,
        maxRendererInFlightCharsByPty: 0,
        activeRendererPtyCount: 0,
        flushScheduled: false,
        peakPendingChars: 0,
        peakMaxPendingCharsByPty: 0,
        peakRendererInFlightChars: 0,
        peakMaxRendererInFlightCharsByPty: 0,
        ackGatedFlushSkipCount: 0,
        hiddenDeliveryGatedPtyCount: 0,
        hiddenDeliveryGatedVisiblePtyCount: 0,
        hiddenDeliveryGatedActivePtyCount: 0,
        deliveryInterestPtyCount: 0,
        hiddenDeliveryDroppedChars: 0,
        hiddenDeliveryDroppedChunks: 0,
        pendingDroppedChars: 0,
        diagnostics: EMPTY_PTY_MAIN_DELIVERY_DIAGNOSTICS,
        rendererLifecycleResetCount: 0,
        lastLifecycleResetClearedChars: 0,
        rendererPtyDispatcherReady: false,
        rendererDispatcherReadyForcedCount: 0
      }),
    resetRendererDeliveryDebug: () => Promise.resolve(),
    onData: () => noopUnsubscribe,
    onReplay: () => noopUnsubscribe,
    onModelRestoreNeeded: () => noopUnsubscribe,
    onHiddenOutputActivity: () => noopUnsubscribe,
    onExit: () => noopUnsubscribe,
    onSpawned: () => noopUnsubscribe,
    onSerializeBufferRequest: () => noopUnsubscribe,
    onClearBufferRequest: () => noopUnsubscribe,
    onResetInputModesRequest: () => noopUnsubscribe,
    sendSerializedBuffer: () => {},
    declarePendingPaneSerializer: () => Promise.resolve(0),
    settlePaneSerializer: () => Promise.resolve(),
    clearPendingPaneSerializer: () => Promise.resolve(),
    reportRendererSerializerReady: () => Promise.resolve(),
    management: {
      asyncIoHealth: () => Promise.resolve({ state: 'unsupported' as const }),
      listSessions: () => Promise.resolve({ sessions: [], degraded: false }),
      killAll: () => Promise.resolve({ killedCount: 0, remainingCount: 0, killedSessionIds: [] }),
      killOne: () => Promise.resolve({ success: false }),
      restart: () => Promise.resolve({ success: false }),
      // Why: web clients can't inspect the host daemon's pid record; 'unknown' keeps the banner hidden.
      macTccAttribution: () =>
        Promise.resolve({ health: 'unknown' as const, folderAccessMismatch: null }),
      // Why: the TCC row belongs to the host's app bundle, which a web client cannot reach.
      resetFolderAccess: () => Promise.resolve({ outcome: 'unsupported' as const }),
      // Why: the host daemon's /proc evidence is not reachable from a web client.
      severedDaemon: () => Promise.resolve({ severed: null }),
      restartSeveredDaemon: () =>
        Promise.resolve({ status: 'refused' as const, reason: 'not-severed' as const })
    }
  }
}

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
    disconnect: () => Promise.resolve(),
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
