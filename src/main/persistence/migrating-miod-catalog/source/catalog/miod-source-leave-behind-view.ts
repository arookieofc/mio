// Offer "Move anyway" only when a consent-free preview shows it clears the blockers.
import type { StoreRuntimeState } from '../../../loading-store/store-runtime-state'
import { collectMiodMigrationUntransferredDependencyCensus } from '../sessions/miod-source-dependency-census'
import { collectMiodMigrationSourceDormantState } from '../dormancy/miod-source-dormant-state'
import type { MiodMigrationDeltaView } from './miod-source-delta-view'

export function createMiodMigrationLeaveBehindView(
  runtime: Pick<StoreRuntimeState, 'state' | 'terminalScrollbackSnapshotStorage'>,
  targetId: string
): MiodMigrationDeltaView {
  // Read-only collectors make a shallow copy sufficient.
  const state = {
    ...runtime.state,
    sshTargets: runtime.state.sshTargets.map((target) =>
      target.id === targetId
        ? { ...target, managedServerLeaveBehind: { confirmedAt: new Date(0).toISOString() } }
        : target
    )
  }
  const storage = runtime.terminalScrollbackSnapshotStorage
  return {
    getRepos: () => state.repos,
    getFolderWorkspaces: () => state.folderWorkspaces,
    getProjectGroups: () => state.projectGroups,
    collectMiodMigrationSourceDormantState: (source, catalog, destinationEnvironmentId) =>
      collectMiodMigrationSourceDormantState(
        state,
        source,
        catalog,
        storage,
        destinationEnvironmentId
      ).payload,
    inspectMiodMigrationUntransferredDependencies: (manifest) =>
      collectMiodMigrationUntransferredDependencyCensus(state, manifest, storage)
  }
}
