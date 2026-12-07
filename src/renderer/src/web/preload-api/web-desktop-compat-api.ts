import type { PreloadApi } from '../../../../shared/desktop-api/api-types'
import type { WslHostsPreloadApi } from '../../../../shared/desktop-api/api/wsl/wsl-hosts-api'
import type {
  WslHostAddResult,
  WslHostCapability,
  WslHostDistro,
  WslHostServerStop,
  WslHostStatus
} from '../../../../shared/remote-runtime/wsl-hosts/wsl-host-types'
import { noopUnsubscribe } from './web-storage'
import { callRuntimeResult } from '../runtime/client/web-runtime-calls'
import { onWslHostStatusChanged } from './web-wsl-runtime-events'

export { createWebDocPreviewApi, createWebWorkspaceSpaceApi } from './web-doc-preview-and-space-api'

/** Automation records and dispatch state are owned by the paired runtime in Tauri. */
export function createWebAutomationsApi(): NonNullable<PreloadApi['automations']> {
  return {
    listExternalManagerForOwner: () =>
      Promise.resolve({ manager: null, error: null, updatedAt: Date.now() }),
    runExternalActionForOwner: () => Promise.resolve(),
    retainExternalScopes: () => Promise.resolve(),
    snapshotWorkspaceName: () => Promise.resolve(0),
    onChanged: () => noopUnsubscribe
  }
}

/** WSL host management is routed through the local miod runtime in Tauri. */
export function createWebWslHostsApi(): WslHostsPreloadApi {
  return {
    getCapability: () =>
      callRuntimeResult<WslHostCapability>('wslHosts.getCapability').catch(() => ({
        serverFiles: false
      })),
    listDistros: () => callRuntimeResult<WslHostDistro[]>('wslHosts.listDistros').catch(() => []),
    add: (args) => callRuntimeResult<WslHostAddResult>('wslHosts.add', args),
    remove: (args) => callRuntimeResult<WslHostServerStop>('wslHosts.remove', args),
    connect: (args) => callRuntimeResult<void>('wslHosts.connect', args),
    getStatuses: () => callRuntimeResult<WslHostStatus[]>('wslHosts.getStatuses').catch(() => []),
    onStatusChanged: onWslHostStatusChanged,
    onCapabilityChanged: () => noopUnsubscribe,
    setVisibleWork: (args) =>
      callRuntimeResult<void>('wslHosts.setVisibleWork', args).catch(() => {}),
    // The paired host owns its own window focus; a browser client cannot raise it.
    focusHost: () => Promise.resolve()
  }
}
