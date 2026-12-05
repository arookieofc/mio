import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeRpcResponse } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import {
  encodePairingCode,
  installBrowserGlobals,
  writeStoredRuntimeEnvironment
} from '../../testing/web-preload-api-test-harness'

describe('web repos preload API', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.doUnmock('../../runtime/client/web-runtime-client')
  })

  it('does not reassign an in-flight catalog when the browser pairs to another server', async () => {
    let resolveCatalog!: (response: RuntimeRpcResponse<unknown>) => void
    const pendingCatalog = new Promise<RuntimeRpcResponse<unknown>>((resolve) => {
      resolveCatalog = resolve
    })
    vi.doMock('../../runtime/client/web-runtime-client', () => ({
      WebRuntimeClient: class {
        call(): Promise<RuntimeRpcResponse<unknown>> {
          return pendingCatalog
        }

        close(): void {}
      }
    }))

    const globals = installBrowserGlobals('Linux')
    writeStoredRuntimeEnvironment(globals.storage, 'web-server-a')
    const { installWebPreloadApi } = await import('../../web-preload-api')
    installWebPreloadApi()
    const catalogPromise = globals.window.api.repos.list()
    const pairingCode = encodePairingCode({
      endpoint: 'wss://server-b.example:443',
      deviceToken: 'server-b-token',
      publicKeyB64: 'server-b-key'
    })
    await globals.window.api.runtimeEnvironments.addFromPairingCode({
      name: 'Server B',
      pairingCode
    })

    resolveCatalog({
      id: 'repo-list',
      ok: true,
      result: {
        repos: [
          {
            id: 'repo-a',
            path: '/srv/a',
            displayName: 'A',
            badgeColor: '#000',
            addedAt: 1,
            executionHostId: 'local'
          }
        ]
      },
      _meta: { runtimeId: 'runtime-a' }
    })

    await expect(catalogPromise).resolves.toMatchObject([
      { id: 'repo-a', executionHostId: 'runtime:web-server-a' }
    ])
    await expect(globals.window.api.runtimeEnvironments.list()).resolves.toMatchObject([
      { name: 'Server B' }
    ])
  })

  it('stamps runtime executionHostId on folder workspace catalog and mutations', async () => {
    vi.doMock('../../runtime/client/web-runtime-client', () => ({
      WebRuntimeClient: class {
        call(method: string): Promise<RuntimeRpcResponse<unknown>> {
          if (method === 'folderWorkspace.list') {
            return Promise.resolve({
              id: 'folder-list',
              ok: true,
              result: {
                folderWorkspaces: [
                  {
                    id: 'fw-1',
                    projectGroupId: 'group-1',
                    name: 'Folder',
                    folderPath: '/srv/folder',
                    createdAt: 1,
                    updatedAt: 1
                  }
                ]
              },
              _meta: { runtimeId: 'runtime-a' }
            })
          }
          if (method === 'folderWorkspace.create') {
            return Promise.resolve({
              id: 'folder-create',
              ok: true,
              result: {
                folderWorkspace: {
                  id: 'fw-2',
                  projectGroupId: 'group-1',
                  name: 'Created',
                  folderPath: '/srv/created',
                  createdAt: 2,
                  updatedAt: 2
                }
              },
              _meta: { runtimeId: 'runtime-a' }
            })
          }
          return Promise.resolve({
            id: 'folder-update',
            ok: true,
            result: {
              folderWorkspace: {
                id: 'fw-2',
                projectGroupId: 'group-1',
                name: 'Renamed',
                folderPath: '/srv/created',
                createdAt: 2,
                updatedAt: 3
              }
            },
            _meta: { runtimeId: 'runtime-a' }
          })
        }

        close(): void {}
      }
    }))

    const globals = installBrowserGlobals('Windows')
    writeStoredRuntimeEnvironment(globals.storage, 'local-miod')
    const { installWebPreloadApi } = await import('../../web-preload-api')
    installWebPreloadApi()

    await expect(globals.window.api.folderWorkspaces.list()).resolves.toMatchObject([
      { id: 'fw-1', executionHostId: 'runtime:local-miod' }
    ])
    await expect(
      globals.window.api.folderWorkspaces.create({
        projectGroupId: 'group-1',
        name: 'Created',
        folderPath: '/srv/created'
      })
    ).resolves.toMatchObject({
      folderWorkspace: { id: 'fw-2', executionHostId: 'runtime:local-miod' }
    })
    await expect(
      globals.window.api.folderWorkspaces.update({
        folderWorkspaceId: 'fw-2',
        updates: { name: 'Renamed' }
      })
    ).resolves.toMatchObject({
      id: 'fw-2',
      executionHostId: 'runtime:local-miod'
    })
  })

  it('wires Tauri PTY and runtime query APIs only on Tauri hosts', async () => {
    const tauriGlobals = installBrowserGlobals('Windows')
    writeStoredRuntimeEnvironment(tauriGlobals.storage, 'local-miod')
    Object.assign(tauriGlobals.window, {
      __TAURI_INTERNALS__: { invoke: vi.fn(() => Promise.resolve(null)) }
    })
    const { installWebPreloadApi } = await import('../../web-preload-api')
    const { createTauriPtyApi } = await import('../web-tauri-pty-api')
    const { createRuntimePtyQueryApi } = await import('../web-terminal-runtime-queries')
    installWebPreloadApi()

    expect(tauriGlobals.window.api.pty.spawn).toBe(createTauriPtyApi().spawn)
    expect(tauriGlobals.window.api.pty.getMainBufferSnapshot).toBe(
      createRuntimePtyQueryApi().getMainBufferSnapshot
    )

    vi.resetModules()
    const webGlobals = installBrowserGlobals('Linux')
    writeStoredRuntimeEnvironment(webGlobals.storage, 'web-server-a')
    const { installWebPreloadApi: installBrowserPreloadApi } = await import('../../web-preload-api')
    installBrowserPreloadApi()

    await expect(
      webGlobals.window.api.pty.spawn({ cols: 80, rows: 24, cwd: '/tmp' })
    ).rejects.toThrow('Local PTYs are unavailable in the web client.')
  })
})
