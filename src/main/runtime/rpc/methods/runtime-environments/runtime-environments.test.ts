import '../../../../../shared/remote-runtime/host-store/environment-store-worker-test-fixture'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildRegistry, type RpcContext } from '../../core'
import { RUNTIME_ENVIRONMENTS_METHODS } from './runtime-environments'

const profileState = vi.hoisted(() => ({ userDataPath: '' }))

vi.mock('../../../../mio-profiles/profile-storage-paths', () => ({
  getProfileUserDataPath: () => profileState.userDataPath
}))

function createPairingLink(endpoint: string, publicKeySeed: number): string {
  const publicKey = Buffer.alloc(32, publicKeySeed).toString('base64')
  return `mio://pair?code=${Buffer.from(
    JSON.stringify({
      v: 2,
      endpoint,
      scope: 'runtime',
      deviceToken: 'test-remote-token',
      publicKeyB64: publicKey
    })
  ).toString('base64url')}`
}

function emptyRpcContext(): RpcContext {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: runtimeEnvironments handlers read only parsed params and getProfileUserDataPath(), never ctx fields.
  return {} as RpcContext
}

describe('runtimeEnvironments RPC methods', () => {
  beforeEach(() => {
    profileState.userDataPath = mkdtempSync(join(tmpdir(), 'mio-runtime-envs-rpc-'))
  })

  afterEach(() => {
    rmSync(profileState.userDataPath, { recursive: true, force: true })
  })

  it('persists, redacts, disconnects, and removes remote environments in userData', async () => {
    const registry = buildRegistry(RUNTIME_ENVIRONMENTS_METHODS)
    const callMethod = async (name: string, params?: unknown): Promise<unknown> => {
      const entry = registry.get(name)
      if (!entry || 'stream' in entry) {
        throw new Error(`Missing method ${name}`)
      }
      const parsed = entry.params ? entry.params.parse(params) : undefined
      return await entry.handler(parsed, emptyRpcContext())
    }

    await expect(callMethod('runtimeEnvironments.list')).resolves.toEqual({ environments: [] })

    const pairingCode = createPairingLink('wss://remote-a.example.test:6881', 7)
    const added = await callMethod('runtimeEnvironments.addFromPairingCode', {
      name: 'Remote A',
      pairingCode
    })
    expect(added).toMatchObject({
      environment: {
        name: 'Remote A'
      }
    })
    const addedRecord =
      typeof added === 'object' && added !== null && 'environment' in added
        ? added.environment
        : null
    const addedId =
      typeof addedRecord === 'object' &&
      addedRecord !== null &&
      'id' in addedRecord &&
      typeof addedRecord.id === 'string'
        ? addedRecord.id
        : ''
    expect(addedId.length).toBeGreaterThan(0)
    const firstEndpoint =
      typeof addedRecord === 'object' &&
      addedRecord !== null &&
      'endpoints' in addedRecord &&
      Array.isArray(addedRecord.endpoints)
        ? addedRecord.endpoints[0]
        : null
    expect(firstEndpoint).not.toHaveProperty('deviceToken')
    expect(firstEndpoint).not.toHaveProperty('publicKeyB64')

    await expect(callMethod('runtimeEnvironments.list')).resolves.toMatchObject({
      environments: [{ id: addedId, name: 'Remote A' }]
    })

    await expect(
      callMethod('runtimeEnvironments.disconnect', { selector: addedId })
    ).resolves.toMatchObject({
      disconnected: { id: addedId }
    })

    await expect(
      callMethod('runtimeEnvironments.getStatus', { selector: addedId })
    ).resolves.toMatchObject({
      ok: false,
      error: { code: 'runtime_manually_disconnected' }
    })

    await expect(
      callMethod('runtimeEnvironments.remove', { selector: addedId })
    ).resolves.toMatchObject({
      removed: { id: addedId }
    })

    await expect(callMethod('runtimeEnvironments.list')).resolves.toEqual({ environments: [] })
  })

  it('rejects loopback access links during verifyAndAdd unless allowLoopback is set', async () => {
    const registry = buildRegistry(RUNTIME_ENVIRONMENTS_METHODS)
    const entry = registry.get('runtimeEnvironments.verifyAndAddFromPairingCode')
    if (!entry || 'stream' in entry || !entry.params) {
      throw new Error('Missing verifyAndAddFromPairingCode')
    }

    const loopbackCode = createPairingLink('ws://127.0.0.1:6881', 9)
    await expect(
      entry.handler(
        entry.params.parse({ name: 'Self', pairingCode: loopbackCode }),
        emptyRpcContext()
      )
    ).resolves.toMatchObject({
      ok: false,
      kind: 'host-unreachable'
    })
  })
})
