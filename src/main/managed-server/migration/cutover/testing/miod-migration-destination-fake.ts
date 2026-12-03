import { vi, type Mock } from 'vitest'
import type {
  MiodMigrationCatalogState,
  MiodMigrationManifest
} from '../../../../../shared/miod-migration/miod-migration-manifest'
import { parseMiodMigrationManifest } from '../../../../../shared/miod-migration/miod-migration-manifest-validation'
import { advertisedMiodMigrationDestinationCapabilities } from '../../../../miod/migration/miod-migration-destination-capabilities'
import { assertMiodMigrationManifestDigest } from '../../../../miod/migration/miod-migration-manifest-digest'
import type { Store } from '../../../../persistence/loading-store/store'
import type { MiodMigrationDestinationCatalog } from '../miod-migration-cutover-coordinator'

type Catalog = MiodMigrationDestinationCatalog

export type FakeMiodMigrationDestination = { commits: number } & {
  [Method in keyof Catalog]: Mock<Catalog[Method]>
}

/** Model idempotent stage and receipt-keyed commit with separate catalog state for each migration, including later deltas. */
export function fakeMiodMigrationDestination(): FakeMiodMigrationDestination {
  const states = new Map<string, 'absent' | 'staged' | 'committed'>()
  const stateOf = (manifest: Pick<MiodMigrationManifest, 'migrationId'>) =>
    states.get(manifest.migrationId) ?? 'absent'
  const view = (manifest: MiodMigrationManifest): MiodMigrationCatalogState => {
    const state = stateOf(manifest)
    const base = { migrationId: manifest.migrationId, manifestSha256: manifest.manifestSha256 }
    if (state === 'committed') {
      return {
        ...base,
        state,
        receipt: {
          version: 1,
          migrationId: manifest.migrationId,
          manifestSha256: manifest.manifestSha256,
          source: manifest.source,
          importedAt: '2026-10-01T00:00:00.000Z',
          repositoryIds: [],
          projectGroupIds: [],
          folderWorkspaceIds: []
        }
      }
    }
    return state === 'staged'
      ? { ...base, state, stagedAt: '2026-10-01T00:00:00.000Z', snapshotUploads: [] }
      : { ...base, state }
  }
  const destination: FakeMiodMigrationDestination = {
    commits: 0,
    readState: vi.fn<Catalog['readState']>(async (manifest: MiodMigrationManifest) =>
      view(manifest)
    ),
    stage: vi.fn<Catalog['stage']>(async (manifest: MiodMigrationManifest) => {
      if (stateOf(manifest) === 'absent') {
        states.set(manifest.migrationId, 'staged')
      }
      return view(manifest)
    }),
    commit: vi.fn<Catalog['commit']>(async (manifest: MiodMigrationManifest) => {
      if (stateOf(manifest) === 'staged') {
        states.set(manifest.migrationId, 'committed')
        destination.commits += 1
      }
      return view(manifest)
    }),
    abort: vi.fn<Catalog['abort']>(async (manifest: MiodMigrationManifest) => {
      const aborted = stateOf(manifest) === 'staged'
      if (aborted) {
        states.set(manifest.migrationId, 'absent')
      }
      return { ...view(manifest), aborted, ...(aborted ? {} : { durableAbsent: true as const }) }
    }),
    abortByReference: vi.fn<Catalog['abortByReference']>(async (manifest) => {
      const identity = {
        migrationId: manifest.migrationId,
        manifestSha256: manifest.manifestSha256
      }
      if (stateOf(manifest) === 'committed') {
        return { ...identity, state: 'committed', aborted: false }
      }
      const aborted = stateOf(manifest) === 'staged'
      states.delete(manifest.migrationId)
      return { ...identity, state: 'absent', aborted, durableAbsent: true }
    }),
    stageChunk: vi.fn<Catalog['stageChunk']>(),
    readCapabilities: vi.fn<Catalog['readCapabilities']>(async () => []),
    stageBlobChunk: vi.fn<Catalog['stageBlobChunk']>()
  }
  return destination
}

/** A host server's real import, behind manifests sent as the RPC handler receives them. */
export function storeBackedMiodMigrationDestination(server: Store): Catalog {
  const sent = (manifest: MiodMigrationManifest): MiodMigrationManifest => {
    const raw = JSON.parse(JSON.stringify(manifest))
    assertMiodMigrationManifestDigest(raw)
    return parseMiodMigrationManifest(raw)
  }
  return {
    readState: async (manifest) => server.getMiodMigrationCatalogState(sent(manifest)),
    stage: async (manifest) => server.stageMiodMigrationCatalog(sent(manifest)),
    commit: async (manifest) => server.commitStagedMiodMigrationCatalog(sent(manifest)),
    abort: async (manifest) => {
      const result = server.abortStagedMiodMigrationCatalog(sent(manifest))
      return result.aborted ? result : { ...result, durableAbsent: true as const }
    },
    abortByReference: async (reference) =>
      server.abortStagedMiodMigrationCatalogByReference(reference),
    stageChunk: async (request) => server.stageMiodMigrationSnapshotChunk(request),
    readCapabilities: async () => advertisedMiodMigrationDestinationCapabilities(),
    stageBlobChunk: async (request) => server.stageMiodMigrationBlobChunk(request)
  }
}
