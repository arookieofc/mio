// Export only additions from older builds by subtracting prior migrations from a profile copy.
import type {
  MiodMigrationCatalogPayload,
  MiodMigrationDormantStatePayload,
  MiodMigrationManifest,
  MiodMigrationManifestSource
} from '../../../../../shared/miod-migration/miod-migration-manifest'
import type { FolderWorkspace } from '../../../../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../../../../shared/project/groups/project-group-types'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { StoreRuntimeState } from '../../../loading-store/store-runtime-state'
import { subtractMiodSourceCatalogState } from './miod-source-catalog-subtraction'
import {
  collectMiodMigrationUntransferredDependencyCensus,
  type MiodMigrationSourceDependencyCensus
} from '../sessions/miod-source-dependency-census'
import { subtractMiodMigrationSourceDormantState } from '../dormancy/miod-source-dormant-subtraction'
import { collectMiodMigrationSourceDormantState } from '../dormancy/miod-source-dormant-state'
import { subtractMiodMigrationScopeWorkspaceSession } from '../sessions/miod-source-workspace-session-subtraction'

export type MiodMigrationDeltaView = {
  getRepos: () => Repo[]
  getFolderWorkspaces: () => FolderWorkspace[]
  getProjectGroups: () => ProjectGroup[]
  collectMiodMigrationSourceDormantState: (
    source: MiodMigrationManifestSource,
    catalog: MiodMigrationCatalogPayload,
    destinationEnvironmentId?: string
  ) => MiodMigrationDormantStatePayload
  inspectMiodMigrationUntransferredDependencies: (
    manifest: MiodMigrationManifest
  ) => MiodMigrationSourceDependencyCensus
}

/** moved includes today's edits to previously migrated rows. */
export function createMiodMigrationDeltaView(
  runtime: Pick<StoreRuntimeState, 'state' | 'terminalScrollbackSnapshotStorage'>,
  moved: MiodMigrationManifest
): MiodMigrationDeltaView {
  const state = structuredClone(runtime.state)
  subtractMiodSourceCatalogState(state, moved)
  subtractMiodMigrationSourceDormantState(state, moved)
  // The server owns the moved projects' tabs now, even ones the older build left unmovable.
  subtractMiodMigrationScopeWorkspaceSession(state, moved)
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
