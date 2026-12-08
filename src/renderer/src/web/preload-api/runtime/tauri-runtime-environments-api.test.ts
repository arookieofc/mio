import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PublicKnownRuntimeEnvironment } from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { RuntimeRpcResponse } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import { pickerExecutionHosts } from '../../../../../shared/execution-host/managed-miod-execution-host'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import {
  encodePairingCode,
  installBrowserGlobals
} from '../../testing/web-preload-api-test-harness'

type RecordedCall = { method: string; params: unknown }

function makeRemoteEnvironment(id: string, name: string): PublicKnownRuntimeEnvironment {
  return {
    id,
    name,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    pairingRevision: 1_700_000_000_000,
    lastUsedAt: null,
    runtimeId: `runtime-${id}`,
    endpoints: [
      {
        id: `ws-${id}`,
        kind: 'websocket',
        label: 'WebSocket',
        endpoint: `wss://${id}.example.test:6881`
      }
    ],
    preferredEndpointId: `ws-${id}`
  }
}

describe('Tauri multi-remote runtime environments routing', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(async () => {
    const { setLocalProxyRuntimeEnvironmentId } =
      await import('../../../../../shared/execution-host/local-proxy-runtime-environment')
    setLocalProxyRuntimeEnvironmentId(undefined)
    vi.unstubAllGlobals()
    vi.doUnmock('../../runtime/client/web-runtime-client')
  })

  async function bootTauriWithMockMiod(
    handler: (method: string, params: unknown) => RuntimeRpcResponse<unknown>
  ) {
    const calls: RecordedCall[] = []
    vi.doMock('../../runtime/client/web-runtime-client', () => ({
      WebRuntimeClient: class {
        connectionEpoch = 1
        statusOwner = null
        call(method: string, params?: unknown): Promise<RuntimeRpcResponse<unknown>> {
          calls.push({ method, params })
          return Promise.resolve(handler(method, params))
        }
        close(): void {}
      }
    }))
    const globals = installBrowserGlobals('Windows')
    Object.assign(globals.window, {
      __TAURI_INTERNALS__: {
        invoke: vi.fn((command: string) =>
          command === 'mio_browser_identity_set_renderer_user_agent'
            ? Promise.resolve(true)
            : Promise.resolve(
                `mio://pair?code=${Buffer.from(
                  JSON.stringify({
                    v: 2,
                    endpoint: 'ws://127.0.0.1:6881',
                    scope: 'runtime',
                    deviceToken: 'local-miod-token',
                    publicKeyB64: Buffer.alloc(32, 3).toString('base64')
                  })
                ).toString('base64url')}`
              )
        )
      }
    })
    const [
      { initializeTauriRuntime, getTauriRuntimeEnvironmentId },
      { createRuntimeEnvironmentsApi },
      { createWebSettingsApi },
      { webRuntimeState }
    ] = await Promise.all([
      import('../../tauri-runtime-startup'),
      import('./web-runtime-environments-api'),
      import('../preferences/web-settings-api'),
      import('../../runtime/client/web-runtime-session')
    ])
    await initializeTauriRuntime()
    const runtimeEnvironments = createRuntimeEnvironmentsApi()
    const { settings } = createWebSettingsApi()
    Object.assign(globals.window, {
      api: {
        runtimeEnvironments,
        settings
      }
    })
    return {
      globals,
      runtimeEnvironments,
      settings,
      calls,
      nativeId: getTauriRuntimeEnvironmentId()!,
      webRuntimeState
    }
  }

  it('omits Mio Local from list() and keeps webRuntimeState.activeEnvironment intact when managing remote servers', async () => {
    const remoteServer = makeRemoteEnvironment('env-prod-1', 'Prod Box')
    const { runtimeEnvironments, settings, calls, nativeId, webRuntimeState } =
      await bootTauriWithMockMiod((method, params) => {
        if (method === 'runtimeEnvironments.list') {
          return {
            id: '1',
            ok: true,
            result: { environments: [remoteServer] },
            _meta: { runtimeId: 'local' }
          }
        }
        if (method === 'runtimeEnvironments.verifyAndAddFromPairingCode') {
          return {
            id: '2',
            ok: true,
            result: {
              ok: true,
              environment: remoteServer,
              runtimeStatus: { runtimeId: 'runtime-env-prod-1' }
            },
            _meta: { runtimeId: 'local' }
          }
        }
        if (method === 'runtimeEnvironments.resolve') {
          return {
            id: '3',
            ok: true,
            result: { environment: remoteServer },
            _meta: { runtimeId: 'local' }
          }
        }
        if (method === 'runtimeEnvironments.call') {
          return {
            id: '4',
            ok: true,
            result: {
              id: 'remote-1',
              ok: true,
              result: { echoed: params },
              _meta: { runtimeId: 'runtime-env-prod-1' }
            },
            _meta: { runtimeId: 'local' }
          }
        }
        return { id: '5', ok: true, result: { localMethod: method }, _meta: { runtimeId: 'local' } }
      })

    const listed = await runtimeEnvironments.list()
    expect(listed.map((env) => env.id)).toEqual(['env-prod-1'])
    expect(listed.some((env) => env.id === nativeId)).toBe(false)

    const addResult = await runtimeEnvironments.verifyAndAddFromPairingCode({
      name: 'Prod Box',
      pairingCode: encodePairingCode({ endpoint: 'wss://prod.example.test:6881' })
    })
    expect(addResult.ok).toBe(true)
    expect(webRuntimeState.activeEnvironment?.id).toBe(nativeId)

    await expect(runtimeEnvironments.disconnect({ selector: nativeId })).rejects.toThrow(
      'Cannot disconnect the local Mio desktop runtime.'
    )
    await expect(runtimeEnvironments.remove({ selector: nativeId })).rejects.toThrow(
      'Cannot remove the local Mio desktop runtime.'
    )
    await expect(runtimeEnvironments.disconnect({ selector: 'active' })).rejects.toThrow(
      'Cannot disconnect the local Mio desktop runtime.'
    )

    await runtimeEnvironments.call({
      selector: nativeId,
      method: 'repo.list'
    })
    expect(calls.at(-1)?.method).toBe('repo.list')

    await runtimeEnvironments.call({
      selector: 'env-prod-1',
      method: 'repo.list'
    })
    expect(calls.at(-1)?.method).toBe('runtimeEnvironments.call')

    const updatedToRemote = await settings.setActiveRuntimeEnvironmentPreference!({
      environmentId: 'env-prod-1'
    })
    expect(updatedToRemote.activeRuntimeEnvironmentId).toBe('env-prod-1')

    const updatedToLocal = await settings.setActiveRuntimeEnvironmentPreference!({
      environmentId: null
    })
    expect(updatedToLocal.activeRuntimeEnvironmentId).toBe(nativeId)
  })

  it('folds the Tauri local proxy host into This computer in execution host pickers', async () => {
    const remoteServer = makeRemoteEnvironment('env-prod-1', 'Prod Box')
    const { nativeId } = await bootTauriWithMockMiod(() => ({
      id: '1',
      ok: true,
      result: {},
      _meta: { runtimeId: 'local' }
    }))

    const { buildExecutionHostRegistry } =
      await import('../../../../../shared/execution-host/execution-host-registry')
    const hosts = buildExecutionHostRegistry({
      repos: [{ executionHostId: toRuntimeExecutionHostId(nativeId), connectionId: null }],
      settings: { activeRuntimeEnvironmentId: nativeId },
      runtimeEnvironments: [remoteServer]
    })
    const pickerHosts = pickerExecutionHosts(hosts)
    expect(pickerHosts.map((host) => host.id)).toEqual(['local', 'runtime:env-prod-1'])
    expect(pickerHosts[0]?.aliasHostIds).toContain(toRuntimeExecutionHostId(nativeId))
    const foldedProxy = hosts.find((host) => host.id === toRuntimeExecutionHostId(nativeId))
    expect(foldedProxy?.mergedIntoHostId).toBe('local')
    expect(foldedProxy?.health).toBe('local')
  })
})
