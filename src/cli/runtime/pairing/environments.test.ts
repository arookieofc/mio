import '../../../shared/remote-runtime/host-store/environment-store-worker-test-fixture'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { encodePairingOffer } from '../../../shared/remote-runtime/pairing/pairing'
import {
  configureRemoteRuntimeE2EEV2HostLatch,
  remoteRuntimeE2EEV2HostLatchStore
} from '../../../shared/remote-runtime/e2ee/node/remote-runtime-e2ee-v2-host-latch'
import { removeTempDirs } from '../../../shared/testing/remove-temp-dirs.test-support'
import { addEnvironmentFromPairingCode, removeEnvironment } from './environments'

describe('removeEnvironment', () => {
  let userDataPath: string
  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), 'mio-env-remove-'))
  })
  afterEach(async () => {
    configureRemoteRuntimeE2EEV2HostLatch(null)
    await removeTempDirs([userDataPath])
  })

  it('forgets the removed environment metadata and its unreferenced pin', async () => {
    const removedKey = Buffer.alloc(32, 7).toString('base64')
    const removed = await addEnvironmentFromPairingCode(userDataPath, {
      name: 'removed',
      pairingCode: encodePairingOffer({ ...pairing, publicKeyB64: removedKey }),
      now: 100
    })
    writeFileSync(join(userDataPath, 'relayed-phone-servers.json'), JSON.stringify([removed.id]))
    writeFileSync(
      join(userDataPath, 'desktop-chat-creation-history.json'),
      JSON.stringify({ [removed.id]: ['session-1'] })
    )
    const latch = remoteRuntimeE2EEV2HostLatchStore()
    latch.latch(removedKey)

    await removeEnvironment(userDataPath, removed.id)

    expect(readJson('relayed-phone-servers.json')).toEqual([])
    expect(readJson('desktop-chat-creation-history.json')).toEqual({})
    // Read through a fresh store: removal configures the profile's on-disk latch.
    configureRemoteRuntimeE2EEV2HostLatch(userDataPath)
    expect(remoteRuntimeE2EEV2HostLatchStore().isLatched(removedKey)).toBe(false)
  })

  function readJson(file: string): unknown {
    return JSON.parse(readFileSync(join(userDataPath, file), 'utf8'))
  }
})

const pairing = {
  v: 2 as const,
  endpoint: 'wss://server.example/runtime',
  deviceToken: 'private-device-token',
  pairedDeviceId: 'paired-client'
}
