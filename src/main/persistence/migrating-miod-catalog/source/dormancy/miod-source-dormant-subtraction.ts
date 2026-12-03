import type { MiodMigrationManifest } from '../../../../../shared/miod-migration/miod-migration-manifest'
import type { PersistedState } from '../../../../../shared/mio-profiles/persisted-state-types'
import { subtractMiodSourceWorktreeMetadata } from '../worktrees/miod-source-worktree-metadata'
import { subtractMiodMigrationSourceAutomationState } from '../automations/miod-source-automation-subtraction'
import { subtractMiodMigrationSourceWorkspaceSession } from '../sessions/miod-source-workspace-session-subtraction'
import { subtractMiodMigrationClientState } from '../clients/miod-source-client-subtraction'

/** Mutate a delta-view copy only. */
export function subtractMiodMigrationSourceDormantState(
  state: PersistedState,
  manifest: MiodMigrationManifest
): void {
  // Include state a downgraded build added even when the manifest had none.
  subtractMiodSourceWorktreeMetadata(state, manifest)
  subtractMiodMigrationSourceAutomationState(state, manifest)
  const dormant = manifest.payload.dormantState
  if (!dormant) {
    return
  }
  dormant.worktreeLineage.forEach((entry) => delete state.worktreeLineageById[entry.sourceKey])
  dormant.workspaceLineage.forEach(
    (entry) => delete state.workspaceLineageByChildKey[entry.sourceKey]
  )
  for (const preset of dormant.sparsePresets) {
    const remaining = (state.sparsePresetsByRepo[preset.repoId] ?? []).filter(
      (entry) => entry.id !== preset.id
    )
    if (remaining.length > 0) {
      state.sparsePresetsByRepo[preset.repoId] = remaining
    } else {
      delete state.sparsePresetsByRepo[preset.repoId]
    }
  }
  for (const entry of dormant.retiredWorktreeNames) {
    delete state.retiredWorktreeNamesByRepo?.[entry.repoId]
  }
  subtractMiodMigrationSourceWorkspaceSession(state, manifest)
  subtractMiodMigrationClientState(state, manifest)
  // Retain snapshot files: the prior durable profile and rollback evidence can still reference them.
}
