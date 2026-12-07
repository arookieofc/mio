import '../../../../shared/remote-runtime/host-store/environment-store-worker-test-fixture'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { KnownRuntimeEnvironmentSchema } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { writeEnvironmentStore } from '../../../../shared/remote-runtime/host-store/runtime-environment-store-file'
import { upsertEphemeralVmRuntime } from '../../../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-runtime-store'
import { toRuntimeExecutionHostId } from '../../../../shared/execution-host/execution-host'
import { removeTempDirs } from '../../../../shared/testing/remove-temp-dirs.test-support'
import type { RuntimeStore } from '../../../runtime/construction/runtime-store-contract'
import { pruneOrphanedRuntimeEnvironments } from './runtime-environment-prune'

const { forgetEnvironmentMetadata } = vi.hoisted(() => ({
  forgetEnvironmentMetadata: vi.fn<(userDataPath: string, environmentId: string) => Promise<void>>(
    async () => undefined
  )
}))
const { liveEnvironmentIds } = vi.hoisted(() => ({ liveEnvironmentIds: new Set<string>() }))

vi.mock('./runtime-environment-metadata-cleanup', () => ({ forgetEnvironmentMetadata }))
vi.mock('../connections/runtime-environment-request-connections', () => ({
  getRuntimeEnvironmentStatusSnapshot: (environmentId: string) =>
    liveEnvironmentIds.has(environmentId) ? { environmentId } : null
}))

describe('pruneOrphanedRuntimeEnvironments', () => {
  let userDataPath: string
  let store: FakeRuntimeStore

  beforeEach(() => {
    userDataPath = mkdtempSync(join(tmpdir(), 'mio-env-prune-'))
    liveEnvironmentIds.clear()
    forgetEnvironmentMetadata.mockClear()
    store = new FakeRuntimeStore([
      'local',
      'ssh:target-1',
      toRuntimeExecutionHostId('orphan'),
      toRuntimeExecutionHostId('saved'),
      toRuntimeExecutionHostId('live'),
      toRuntimeExecutionHostId('managed'),
      'runtime:unresolved-owner'
    ])
    saveEnvironments(userDataPath, ['saved'])
    liveEnvironmentIds.add('live')
    upsertEphemeralVmRuntime(userDataPath, {
      id: 'vm-1',
      recipeId: 'recipe',
      runtimeEnvironmentId: 'managed',
      status: 'running',
      cleanupStatus: 'not_started',
      createdAt: 1,
      updatedAt: 1
    })
  })
  afterEach(async () => {
    await removeTempDirs([userDataPath])
  })

  it('clears only the orphaned runtime partition, keeping every other host', async () => {
    const result = await pruneOrphanedRuntimeEnvironments(store.asRuntimeStore(), userDataPath)

    expect(result).toEqual({
      dryRun: false,
      unverifiable: false,
      pruned: [{ hostId: 'runtime:orphan', environmentId: 'orphan' }]
    })
    expect(store.hostIds).toEqual([
      'local',
      'ssh:target-1',
      'runtime:saved',
      'runtime:live',
      'runtime:managed',
      'runtime:unresolved-owner'
    ])
    expect(store.clearedSnapshots).toEqual(['orphan', 'orphan', 'orphan'])
    expect(store.flushes).toBe(1)
    expect(forgetEnvironmentMetadata).toHaveBeenCalledExactlyOnceWith(userDataPath, 'orphan')
  })

  it('reports the orphan without touching the store on a dry run', async () => {
    const result = await pruneOrphanedRuntimeEnvironments(store.asRuntimeStore(), userDataPath, {
      dryRun: true
    })

    expect(result.pruned).toEqual([{ hostId: 'runtime:orphan', environmentId: 'orphan' }])
    expect(store.hostIds).toContain('runtime:orphan')
    expect(store.clearedSnapshots).toEqual([])
    expect(store.flushes).toBe(0)
    expect(forgetEnvironmentMetadata).not.toHaveBeenCalled()
  })

  it('cleans nothing when the saved registry cannot be read', async () => {
    const emptyUserDataPath = mkdtempSync(join(tmpdir(), 'mio-env-prune-empty-'))

    try {
      const result = await pruneOrphanedRuntimeEnvironments(
        store.asRuntimeStore(),
        emptyUserDataPath
      )

      expect(result).toEqual({ dryRun: false, unverifiable: true, pruned: [] })
      expect(store.hostIds).toContain('runtime:orphan')
      expect(forgetEnvironmentMetadata).not.toHaveBeenCalled()
    } finally {
      await removeTempDirs([emptyUserDataPath])
    }
  })

  it('cleans nothing when the ephemeral VM runtime store cannot be parsed', async () => {
    writeFileSync(join(userDataPath, 'mio-ephemeral-vm-runtimes.json'), '{not-json')

    const result = await pruneOrphanedRuntimeEnvironments(store.asRuntimeStore(), userDataPath)

    expect(result).toEqual({ dryRun: false, unverifiable: true, pruned: [] })
    expect(store.hostIds).toContain('runtime:orphan')
    expect(forgetEnvironmentMetadata).not.toHaveBeenCalled()
  })

  it('clears the named environment even when it is still saved, connected, or a managed VM', async () => {
    for (const environmentId of ['saved', 'live', 'managed']) {
      const result = await pruneOrphanedRuntimeEnvironments(store.asRuntimeStore(), userDataPath, {
        environmentId
      })
      expect(result.pruned).toEqual([
        { hostId: toRuntimeExecutionHostId(environmentId), environmentId }
      ])
    }

    expect(store.hostIds).toEqual([
      'local',
      'ssh:target-1',
      'runtime:orphan',
      'runtime:unresolved-owner'
    ])
    expect(forgetEnvironmentMetadata.mock.calls.map(([, id]) => id)).toEqual([
      'saved',
      'live',
      'managed'
    ])
  })

  it('still forgets the named environment files once its partition is already gone', async () => {
    const result = await pruneOrphanedRuntimeEnvironments(store.asRuntimeStore(), userDataPath, {
      environmentId: 'already-gone'
    })

    expect(result.pruned).toEqual([])
    expect(forgetEnvironmentMetadata).toHaveBeenCalledExactlyOnceWith(userDataPath, 'already-gone')
    expect(store.flushes).toBe(0)
  })
})

class FakeRuntimeStore {
  hostIds: string[]
  readonly clearedSnapshots: string[] = []
  flushes = 0

  constructor(hostIds: string[]) {
    this.hostIds = [...hostIds]
  }

  asRuntimeStore(): RuntimeStore {
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the fake implements only the optional store members the prune path calls.
    return this as unknown as RuntimeStore
  }

  getWorkspaceSessionHostIds(): string[] {
    return [...this.hostIds]
  }

  pruneRuntimeWorkspaceSessionHost(hostId: string): boolean {
    const before = this.hostIds.length
    this.hostIds = this.hostIds.filter((candidate) => candidate !== hostId)
    return this.hostIds.length !== before
  }

  setRemoteLayoutSnapshot(environmentId: string, snapshot: unknown): void {
    this.noteClear(environmentId, snapshot)
  }

  setHostRepoCatalogSnapshot(environmentId: string, snapshot: unknown): void {
    this.noteClear(environmentId, snapshot)
  }

  setPairedPortForwards(environmentId: string, forwards: unknown): void {
    this.noteClear(environmentId, forwards)
  }

  async flushPendingOrThrowAsync(): Promise<void> {
    this.flushes += 1
  }

  private noteClear(environmentId: string, value: unknown): void {
    expect(value).toBeNull()
    this.clearedSnapshots.push(environmentId)
  }
}

function saveEnvironments(userDataPath: string, ids: readonly string[]): void {
  writeEnvironmentStore(userDataPath, {
    version: 1,
    environments: ids.map((id) =>
      KnownRuntimeEnvironmentSchema.parse({
        id,
        name: id,
        createdAt: 1,
        updatedAt: 1,
        lastUsedAt: null,
        runtimeId: null,
        endpoints: [
          {
            id: 'endpoint-1',
            kind: 'websocket',
            label: 'WebSocket',
            endpoint: 'ws://127.0.0.1:1234',
            deviceToken: `token-${id}`,
            publicKeyB64: `key-${id}`
          }
        ],
        preferredEndpointId: 'endpoint-1'
      })
    )
  })
}
