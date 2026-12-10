import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { removeTreeSync } from '../../../shared/file-write/windows-transient-lock-removal'
import { MioRuntimeService } from '../../runtime/mio-runtime'
import { OrchestrationDb } from '../../runtime/orchestration/db/orchestration-db'
import { RUNTIME_PAIRING_OFFER_TTL_MS } from '../../runtime/rpc/server/pairing/pairing-offer-expiry'
import { MioRuntimeRpcServer } from '../../runtime/rpc/server/runtime-rpc'
import { handleDesktopMobilePairingRequest } from './miod-desktop-mobile-pairing'

type TestServer = {
  db: OrchestrationDb
  rpc: MioRuntimeRpcServer
  stop: () => Promise<void>
}

async function startRpcServer(
  userDataPath: string,
  options: { ignoreLegacyBootstrapRuntimeExposure?: boolean } = {}
): Promise<TestServer> {
  const db = new OrchestrationDb(':memory:')
  const runtime = new MioRuntimeService()
  runtime.setOrchestrationDb(db)
  const rpc = new MioRuntimeRpcServer({
    runtime,
    userDataPath,
    enableWebSocket: true,
    wsPort: 0,
    ...options
  })
  await rpc.start()
  return {
    db,
    rpc,
    stop: async () => {
      await rpc.stop()
      db.close()
    }
  }
}

type PairingReply = Awaited<ReturnType<typeof handleDesktopMobilePairingRequest>>

function expectAvailableDeviceId(result: PairingReply): string {
  expect(result.ok).toBe(true)
  if (
    !result.ok ||
    !result.value ||
    typeof result.value !== 'object' ||
    !('available' in result.value) ||
    result.value.available !== true ||
    !('deviceId' in result.value) ||
    typeof result.value.deviceId !== 'string'
  ) {
    throw new Error('Expected available pairing offer with deviceId')
  }
  return result.value.deviceId
}

function expectGrantIds(result: PairingReply): string[] {
  expect(result.ok).toBe(true)
  if (
    !result.ok ||
    !result.value ||
    typeof result.value !== 'object' ||
    !('grants' in result.value) ||
    !Array.isArray(result.value.grants)
  ) {
    throw new Error('Expected runtime grants response')
  }
  return result.value.grants.map((grant) => {
    if (
      !grant ||
      typeof grant !== 'object' ||
      !('deviceId' in grant) ||
      typeof grant.deviceId !== 'string'
    ) {
      throw new Error('Expected grant with deviceId')
    }
    return grant.deviceId
  })
}

describe('miod desktop runtime pairing handler', () => {
  const cleanups: (() => Promise<void>)[] = []

  afterEach(async () => {
    vi.useRealTimers()
    while (cleanups.length > 0) {
      await cleanups.pop()!()
    }
  })

  function tempDir(): string {
    const dir = mkdtempSync(join(tmpdir(), 'mio-desktop-runtime-pairing-'))
    cleanups.push(async () => {
      removeTreeSync(dir)
    })
    return dir
  }

  it('keeps loopback on this-computer links and widens to 0.0.0.0 on network runtime links', async () => {
    const server = await startRpcServer(tempDir())
    cleanups.push(server.stop)

    const localResult = await handleDesktopMobilePairingRequest(server.rpc, {
      action: 'runtime-pair',
      address: '127.0.0.1',
      reach: 'this-computer'
    })
    expect(localResult.ok).toBe(true)
    expect(localResult.ok && localResult.value).toMatchObject({
      available: true,
      endpoint: expect.stringMatching(/^ws:\/\/127\.0\.0\.1:\d+$/)
    })
    expect(server.rpc.getBoundWebSocketHost()).toBe('127.0.0.1')

    const networkResult = await handleDesktopMobilePairingRequest(server.rpc, {
      action: 'runtime-pair',
      address: '192.0.2.10:26022',
      rotate: true,
      reach: 'network'
    })
    expect(networkResult.ok).toBe(true)
    expect(networkResult.ok && networkResult.value).toMatchObject({
      available: true,
      endpoint: 'ws://192.0.2.10:26022',
      expiresAt: expect.any(Number)
    })
    expect(server.rpc.getBoundWebSocketHost()).toBe('0.0.0.0')

    const sharedId = expectAvailableDeviceId(networkResult)
    const grantsResult = await handleDesktopMobilePairingRequest(server.rpc, {
      action: 'runtime-grants'
    })
    expect(grantsResult).toEqual({
      ok: true,
      value: {
        grants: [
          expect.objectContaining({
            deviceId: sharedId,
            lastSeenAt: null
          })
        ]
      }
    })
  })

  it('excludes and protects the active local desktop session and its fork from runtime grants and revocation', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    const startMs = 1_800_000_000_000
    vi.setSystemTime(startMs)

    const server = await startRpcServer(tempDir())
    cleanups.push(server.stop)
    const registry = server.rpc.getDeviceRegistry()!

    const localOffer = server.rpc.createPairingOffer({
      address: '127.0.0.1',
      name: 'CLI 2026/12/7',
      scope: 'runtime',
      reach: 'this-computer'
    })
    expect(localOffer.available).toBe(true)
    if (!localOffer.available) {
      throw new Error('Expected local desktop offer')
    }
    registry.updateLastSeen(localOffer.deviceId)
    const localFork = registry.forkDeviceKey(
      localOffer.deviceId,
      Buffer.alloc(32, 7).toString('base64'),
      'Mio Local'
    )
    const pairingOptions = { getLocalDesktopDeviceId: () => localOffer.deviceId }

    const expiringResult = await handleDesktopMobilePairingRequest(
      server.rpc,
      { action: 'runtime-pair', address: '127.0.0.1', reach: 'this-computer' },
      pairingOptions
    )
    expect(expiringResult).toMatchObject({ ok: true, value: { available: true } })

    vi.setSystemTime(startMs + RUNTIME_PAIRING_OFFER_TTL_MS + 1000)

    const activeShared = await handleDesktopMobilePairingRequest(
      server.rpc,
      { action: 'runtime-pair', address: '192.0.2.20:26022', rotate: true, reach: 'network' },
      pairingOptions
    )
    const sharedDeviceId = expectAvailableDeviceId(activeShared)

    const grants = await handleDesktopMobilePairingRequest(
      server.rpc,
      { action: 'runtime-grants' },
      pairingOptions
    )
    expect(expectGrantIds(grants)).toEqual([sharedDeviceId])

    expect(
      await handleDesktopMobilePairingRequest(
        server.rpc,
        { action: 'revoke-runtime', deviceId: localOffer.deviceId },
        pairingOptions
      )
    ).toEqual({ ok: true, value: { revoked: false } })

    expect(
      await handleDesktopMobilePairingRequest(
        server.rpc,
        { action: 'revoke-runtime', deviceId: localFork.deviceId },
        pairingOptions
      )
    ).toEqual({ ok: true, value: { revoked: false } })

    expect(registry.getDevice(localOffer.deviceId)).not.toBeNull()
    expect(registry.getDevice(localFork.deviceId)).not.toBeNull()

    expect(
      await handleDesktopMobilePairingRequest(
        server.rpc,
        { action: 'revoke-runtime', deviceId: sharedDeviceId },
        pairingOptions
      )
    ).toEqual({ ok: true, value: { revoked: true } })
    expect(registry.getDevice(sharedDeviceId)).toBeNull()
  })

  it('ignores legacy CLI bootstrap rows on restart yet restores 0.0.0.0 after a shared runtime grant connects', async () => {
    const userDataPath = tempDir()

    const first = await startRpcServer(userDataPath, {
      ignoreLegacyBootstrapRuntimeExposure: true
    })
    const legacyCli = first.rpc.createPairingOffer({
      address: '127.0.0.1',
      name: 'CLI 2026/12/4',
      scope: 'runtime',
      reach: 'network'
    })
    if (!legacyCli.available) {
      throw new Error('Expected legacy CLI offer')
    }
    first.rpc.getDeviceRegistry()!.updateLastSeen(legacyCli.deviceId)
    await first.stop()

    const second = await startRpcServer(userDataPath, {
      ignoreLegacyBootstrapRuntimeExposure: true
    })
    expect(second.rpc.getBoundWebSocketHost()).toBe('127.0.0.1')

    const shared = await handleDesktopMobilePairingRequest(second.rpc, {
      action: 'runtime-pair',
      address: '192.0.2.30:26022',
      reach: 'network'
    })
    const sharedId = expectAvailableDeviceId(shared)
    // Connecting strips offerExpiresAt on first sighting; persistence of restoresNetworkExposure keeps it network-bound.
    second.rpc.getDeviceRegistry()!.updateLastSeen(sharedId)
    expect(second.rpc.getDeviceRegistry()!.getDevice(sharedId)?.offerExpiresAt).toBeUndefined()
    await second.stop()

    const third = await startRpcServer(userDataPath, {
      ignoreLegacyBootstrapRuntimeExposure: true
    })
    cleanups.push(third.stop)
    expect(third.rpc.getBoundWebSocketHost()).toBe('0.0.0.0')
  })
})
