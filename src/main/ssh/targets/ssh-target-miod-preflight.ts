/** Read-only export preflight: catalog rows and representable dormant state can migrate; ownership, live leases and untransferred dependencies block. */
import { isLiveSshPtyLease } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { Store } from '../../persistence/loading-store/store'
import type {
  MiodMigrationBlocker,
  MiodMigrationPreflight
} from '../../../shared/miod-migration/miod-migration-preflight'
import {
  createMiodMigrationManifest,
  type MiodMigrationExportStore
} from '../../persistence/migrating-miod-catalog/source/catalog/miod-migration-manifest-export'
import { collectTargetCatalogBlockers, resolveMiodPreflightTarget } from './ssh-target-miod-claims'
import { collectUntransferredDependentBlockers } from './ssh-target-miod-dependents'
import {
  preservesMiodMigrationBridgedPanes,
  type MiodMigrationPaneLeasePredicate
} from '../migration-source/miod-migration-bridged-panes'

export type MiodMigrationPreflightStore = MiodMigrationExportStore &
  Pick<
    Store,
    'getSshTarget' | 'getSshRemotePtyLeases' | 'inspectMiodMigrationUntransferredDependencies'
  >

/** `owner` passes the environment's own fence only when its migration journal is on disk. */
export function preflightMiodMigrationExport(
  store: MiodMigrationPreflightStore,
  targetId: string,
  owner?: { environmentId: string; recorded: boolean },
  /** COMPAT(legacy-relay-bridge): leases a bridged proof left running for the bridge. */
  bridgedPtyIds: readonly string[] = []
): MiodMigrationPreflight {
  const resolved = resolveMiodPreflightTarget(store, targetId, owner)
  if ('result' in resolved) {
    return resolved.result
  }
  const { target } = resolved
  const blockers: MiodMigrationBlocker[] = [...collectTargetCatalogBlockers(store, target)]
  const terminalLeases = store
    .getSshRemotePtyLeases(targetId)
    .filter((lease) => isLiveSshPtyLease(lease) && !bridgedPtyIds.includes(lease.ptyId))
    .map(({ ptyId, worktreeId, tabId, leafId, state, updatedAt }) => ({
      ptyId,
      worktreeId,
      tabId,
      leafId,
      state,
      updatedAt
    }))
  if (terminalLeases.length > 0) {
    // A relay PTY cannot move to miod; its work must finish first.
    blockers.push({
      code: 'miod_migration_direct_ssh_terminal_leases',
      category: 'live-or-unverifiable',
      terminalLeases
    })
  }
  blockers.push(
    ...collectUntransferredDependentBlockers(store, createMiodMigrationManifest(store, target))
  )
  return {
    targetId,
    targetLabel: target.label,
    claimable: !blockers.some(isBlockingMiodMigrationBlocker),
    blockers
  }
}

/** Confirmed Move anyway can leave saved state, but desktop drafts that cannot be left still block. */
export function leaveBehindClearsMiodMigrationBlockers(
  store: MiodMigrationPreflightStore & Pick<Store, 'createMiodMigrationLeaveBehindView'>,
  targetId: string,
  bridgedPtyIds: readonly string[] = [],
  isBridgedPaneLease?: MiodMigrationPaneLeasePredicate
): boolean {
  const view = store.createMiodMigrationLeaveBehindView(targetId)
  const preflight = preflightMiodMigrationExport(
    {
      ...view,
      getSshTarget: (id) => store.getSshTarget(id),
      getSshRemotePtyLeases: (id) => store.getSshRemotePtyLeases(id)
    },
    targetId,
    undefined,
    bridgedPtyIds
  )
  const target = store.getSshTarget(targetId)
  return (
    preflight.claimable &&
    target !== undefined &&
    preservesMiodMigrationBridgedPanes(
      createMiodMigrationManifest(view, target).payload,
      store.getSshRemotePtyLeases(targetId),
      bridgedPtyIds,
      isBridgedPaneLease
    )
  )
}

/** Only saved state blocks: a confirmed "Move anyway" may leave it on this desktop. */
export function onlyLeavableMiodMigrationBlockers(
  blockers: readonly MiodMigrationBlocker[]
): boolean {
  const blocking = blockers.filter(isBlockingMiodMigrationBlocker)
  return (
    blocking.length > 0 &&
    blocking.every((blocker) => blocker.code === 'miod_migration_dependent_state')
  )
}

export function isBlockingMiodMigrationBlocker(blocker: MiodMigrationBlocker): boolean {
  return (
    blocker.category !== 'drainable-static-state' &&
    blocker.code !== 'miod_migration_saved_port_forwards'
  )
}
