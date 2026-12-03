/** Subtract earlier migrations' currently retained rows/state; export only additions. Never merge overlapping old source copies over server-owned state. */
import type {
  MiodDeltaMovePreview,
  MiodDeltaMoveRow
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import type {
  MiodMigrationCatalogPayload,
  MiodMigrationManifest
} from '../../../../shared/miod-migration/miod-migration-manifest'
import {
  isRetainedMiodMigrationSourceCutover,
  type MiodMigrationSourceCutover
} from '../../../../shared/miod-migration/miod-migration-source-cutover'

import type { SshTarget } from '../../../../shared/remote-runtime/ssh/ssh-types'
import type { Store } from '../../../persistence/loading-store/store'
import { collectMiodMigrationSourceCatalog } from '../../../persistence/migrating-miod-catalog/source/catalog/miod-source-catalog'
import { listMiodMigrationCutoverChainForTarget } from '../../../persistence/migrating-miod-catalog/cutover-journals/miod-migration-cutover-journal'
import {
  createMiodMigrationManifest,
  miodMigrationCatalogIds,
  type MiodMigrationCatalogIds
} from '../../../persistence/migrating-miod-catalog/source/catalog/miod-migration-manifest-export'
import type { MiodMigrationSnapshotSource } from '../transfers/miod-migration-snapshot-coordinator'
import { collectUntransferredDependentBlockers } from '../../../ssh/targets/ssh-target-miod-dependents'
import type { MiodMigrationPreflightStore } from '../../../ssh/targets/ssh-target-miod-preflight'

export type MiodDeltaSourceStore = MiodMigrationPreflightStore & MiodMigrationSnapshotSource

export function unfinishedMiodDelta(
  chain: readonly MiodMigrationSourceCutover[]
): MiodMigrationSourceCutover | null {
  const head = chain.at(-1)
  return head?.supersedesMigrationId &&
    head.phase !== 'source-retired' &&
    !isRetainedMiodMigrationSourceCutover(head)
    ? head
    : null
}

export function committedMiodMigrationChain(
  chain: readonly MiodMigrationSourceCutover[]
): MiodMigrationSourceCutover[] {
  return (unfinishedMiodDelta(chain) ? chain.slice(0, -1) : chain).filter(
    (cutover) => cutover.phase === 'destination-committed' || cutover.phase === 'source-retired'
  )
}

export function miodDeltaSourceStore(
  store: Store,
  target: SshTarget,
  moved: readonly MiodMigrationSourceCutover[],
  /** Older interrupted deltas may still include server-owned groups. */
  journaled?: MiodMigrationManifest
): MiodDeltaSourceStore {
  const ids = miodMigrationCatalogIds(moved.map((cutover) => cutover.manifest.payload))
  // Never move projects/groups already owned through earlier links.
  const linked = moved.flatMap((cutover) => cutover.linkedRepositoryIds ?? [])
  const linkedGroups = moved.flatMap((cutover) => cutover.linkedProjectGroupIds ?? [])
  const linkedFolders = moved.flatMap((cutover) => cutover.linkedFolderWorkspaceIds ?? [])
  // New rows reference server-owned groups; exporting retained copies could overwrite newer server edits.
  const serverGroups = new Set([...ids.projectGroupIds, ...linkedGroups])
  const exported = new Set(journaled?.payload.projectGroups.map((group) => group.id))
  return miodSourceStoreWithout(
    store,
    target,
    {
      ...ids,
      repositoryIds: new Set([...ids.repositoryIds, ...linked]),
      folderWorkspaceIds: new Set([...ids.folderWorkspaceIds, ...linkedFolders]),
      projectGroupIds: serverGroups
    },
    moved.at(-1)?.destinationEnvironmentId,
    new Set([...serverGroups].filter((id) => !exported.has(id)))
  )
}

export function miodSourceStoreWithout(
  store: Store,
  target: SshTarget,
  owned: MiodMigrationCatalogIds,
  destinationEnvironmentId: string | undefined,
  /** Groups the server's record wins for: never exported, even while a moving row sits in one. */
  serverGroupIds: ReadonlySet<string> = new Set()
): MiodDeltaSourceStore {
  const ownedNow = createMiodMigrationManifest(store, target, {
    destinationEnvironmentId,
    onlyCatalog: owned
  })
  const view = store.createMiodMigrationDeltaView(ownedNow)
  return {
    ...view,
    serverOwnedProjectGroupIds: serverGroupIds,
    getSshTarget: (id) => store.getSshTarget(id),
    getSshRemotePtyLeases: (id) => store.getSshRemotePtyLeases(id),
    readMiodMigrationSourceSnapshotChunk: (...args) =>
      store.readMiodMigrationSourceSnapshotChunk(...args)
  }
}

export type MiodDeltaMovePlan = MiodDeltaMovePreview & {
  manifest: MiodMigrationManifest
  moved: MiodMigrationSourceCutover[]
  head: MiodMigrationSourceCutover
  resumes: MiodMigrationSourceCutover | null
  source: MiodDeltaSourceStore
}

export function planMiodDeltaMove(
  userDataPath: string,
  store: Store,
  target: SshTarget,
  options: { migrationId?: string; now?: () => Date } = {}
): MiodDeltaMovePlan {
  const environmentId = target.miodFence?.environmentId
  if (!environmentId || !target.miodFence?.sourceChangedAt) {
    throw new Error('miod_delta_not_changed')
  }
  const chain = listMiodMigrationCutoverChainForTarget(userDataPath, target.id)
  const resumes = unfinishedMiodDelta(chain)
  const moved = committedMiodMigrationChain(chain)
  const head = chain.at(resumes ? -2 : -1)
  if (
    !head ||
    !isRetainedMiodMigrationSourceCutover(head) ||
    moved.at(-1)?.migrationId !== head.migrationId
  ) {
    throw new Error('miod_delta_no_retained_migration')
  }
  const source = miodDeltaSourceStore(store, target, moved, resumes?.manifest)
  const manifest =
    resumes?.manifest ??
    createMiodMigrationManifest(source, target, {
      migrationId: options.migrationId,
      now: options.now,
      destinationEnvironmentId: environmentId
    })
  const current = collectMiodMigrationSourceCatalog(store, target)
  return {
    sshTargetId: target.id,
    environmentId,
    added: catalogRows(manifest.payload),
    notReflected: notReflected(
      current,
      moved.map((cutover) => cutover.manifest.payload)
    ),
    blockers: collectUntransferredDependentBlockers(source, manifest),
    manifest,
    moved,
    head,
    resumes,
    source
  }
}

function catalogRows(catalog: MiodMigrationCatalogPayload): MiodDeltaMoveRow[] {
  return [
    ...catalog.repositories.map((row) => ({
      kind: 'repository' as const,
      id: row.id,
      label: row.displayName
    })),
    ...catalog.folderWorkspaces.map((row) => ({
      kind: 'folder-workspace' as const,
      id: row.id,
      label: row.name
    })),
    ...catalog.projectGroups.map((row) => ({
      kind: 'project-group' as const,
      id: row.id,
      label: row.name
    }))
  ]
}

/** Rows earlier migrations moved that an older build has since changed or removed. */
function notReflected(
  current: MiodMigrationCatalogPayload,
  movedPayloads: readonly MiodMigrationCatalogPayload[]
): MiodDeltaMovePreview['notReflected'] {
  const latestMoved = new Map<string, { row: MiodDeltaMoveRow; identity: string }>()
  for (const payload of movedPayloads) {
    for (const row of catalogRows(payload)) {
      latestMoved.set(`${row.kind}:${row.id}`, { row, identity: identityOf(payload, row) })
    }
  }
  const currentByKey = new Map(
    catalogRows(current).map((row) => [`${row.kind}:${row.id}`, identityOf(current, row)])
  )
  const edited: MiodDeltaMoveRow[] = []
  const removed: MiodDeltaMoveRow[] = []
  for (const [key, moved] of latestMoved) {
    const identity = currentByKey.get(key)
    if (identity === undefined) {
      removed.push(moved.row)
    } else if (identity !== moved.identity) {
      edited.push(moved.row)
    }
  }
  return { edited, removed }
}

function identityOf(catalog: MiodMigrationCatalogPayload, row: MiodDeltaMoveRow): string {
  switch (row.kind) {
    case 'repository': {
      const repo = catalog.repositories.find((entry) => entry.id === row.id)
      return `${repo?.path}\0${repo?.displayName}`
    }
    case 'folder-workspace': {
      const folder = catalog.folderWorkspaces.find((entry) => entry.id === row.id)
      return `${folder?.folderPath}\0${folder?.name}`
    }
    case 'project-group':
      return catalog.projectGroups.find((entry) => entry.id === row.id)?.name ?? ''
  }
}
