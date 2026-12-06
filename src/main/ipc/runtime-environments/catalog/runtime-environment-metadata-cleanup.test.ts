import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { KnownRuntimeEnvironmentSchema } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import {
  configureRemoteRuntimeE2EEV2HostLatch,
  remoteRuntimeE2EEV2HostLatchStore
} from '../../../../shared/remote-runtime/e2ee/node/remote-runtime-e2ee-v2-host-latch'
import { removeTempDirs } from '../../../../shared/testing/remove-temp-dirs.test-support'
import {
  forgetEnvironmentMetadata,
  forgetUnreferencedHostPins
} from './runtime-environment-metadata-cleanup'

describe('forgetEnvironmentMetadata', () => {
  let userDataPath: string
  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), 'mio-env-metadata-'))
  })
  afterEach(async () => {
    await removeTempDirs([userDataPath])
  })

  it('drops the removed environment from the relay and chat-history files only', async () => {
    writeFileSync(
      join(userDataPath, 'relayed-phone-servers.json'),
      JSON.stringify(['env-a', 'env-b'])
    )
    writeFileSync(
      join(userDataPath, 'desktop-chat-creation-history.json'),
      JSON.stringify({ 'env-a': ['session-1'], 'env-b': ['session-2'] })
    )

    await forgetEnvironmentMetadata(userDataPath, 'env-a')

    expect(readJson(join(userDataPath, 'relayed-phone-servers.json'))).toEqual(['env-b'])
    expect(readJson(join(userDataPath, 'desktop-chat-creation-history.json'))).toEqual({
      'env-b': ['session-2']
    })
  })

  it('leaves a missing metadata file absent instead of failing the removal', async () => {
    await expect(forgetEnvironmentMetadata(userDataPath, 'env-a')).resolves.toBeUndefined()
  })
})

describe('forgetUnreferencedHostPins', () => {
  let userDataPath: string
  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), 'mio-env-pins-'))
  })
  afterEach(async () => {
    await removeTempDirs([userDataPath])
  })

  it('unlatches only the pins no remaining saved environment references', () => {
    configureRemoteRuntimeE2EEV2HostLatch(userDataPath)
    const latch = remoteRuntimeE2EEV2HostLatchStore()
    latch.latch('shared-key')
    latch.latch('removed-only-key')

    forgetUnreferencedHostPins(
      userDataPath,
      environment('removed', ['shared-key', 'removed-only-key']),
      [environment('kept', ['shared-key'])]
    )

    expect(latch.isLatched('shared-key')).toBe(true)
    expect(latch.isLatched('removed-only-key')).toBe(false)
  })
})

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'))
}

function environment(id: string, publicKeyB64s: readonly string[]) {
  return KnownRuntimeEnvironmentSchema.parse({
    id,
    name: id,
    createdAt: 1,
    updatedAt: 1,
    lastUsedAt: null,
    runtimeId: null,
    endpoints: publicKeyB64s.map((publicKeyB64, index) => ({
      id: `endpoint-${index}`,
      kind: 'websocket',
      label: 'WebSocket',
      endpoint: `ws://127.0.0.1:${1234 + index}`,
      deviceToken: `token-${index}`,
      publicKeyB64
    })),
    preferredEndpointId: 'endpoint-0'
  })
}
