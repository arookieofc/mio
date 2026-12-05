// Drafts stay on this desktop; commit retargets their host records and restore checks disk baselines.
import type { MiodMigrationManifest } from '../../../../../shared/miod-migration/miod-migration-manifest'
import type { PersistedState } from '../../../../../shared/mio-profiles/persisted-state-types'
import type {
  PersistedOpenFile,
  WorkspaceSessionState
} from '../../../../../shared/workspace-session/workspace-session-state-types'
import {
  createMiodMigrationSourceScope,
  miodMigrationOwnerMatchesScope,
  miodMigrationPartitionScope,
  unqualifyMiodMigrationOwnerKey
} from '../catalog/miod-source-scope'
import { miodMigrationSessionPartitions } from '../sessions/miod-source-session-partitions'

export type MiodMigrationSourceDrafts = Record<string, PersistedOpenFile[]>

export function isHostBoundOpenFile(file: PersistedOpenFile): boolean {
  return file.externalSshTargetId !== undefined || Boolean(file.runtimeEnvironmentId)
}

export function collectMiodMigrationSourceDrafts(
  state: PersistedState,
  manifest: Pick<MiodMigrationManifest, 'source' | 'payload'>
): MiodMigrationSourceDrafts {
  const sourceScope = createMiodMigrationSourceScope({
    source: manifest.source,
    catalog: manifest.payload,
    repos: state.repos
  })
  // Prefer the host copy on duplicate files, matching app reads.
  const partitions = miodMigrationSessionPartitions(state, sourceScope).sort(
    ([a], [b]) => Number(b === sourceScope.hostId) - Number(a === sourceScope.hostId)
  )
  const drafts = new Map<string, Map<string, PersistedOpenFile>>()
  for (const [partitionId, session] of partitions) {
    const scope = miodMigrationPartitionScope(sourceScope, partitionId)
    for (const [ownerKey, files] of Object.entries(session.openFilesByWorktree ?? {})) {
      if (!miodMigrationOwnerMatchesScope(ownerKey, scope)) {
        continue
      }
      const key = unqualifyMiodMigrationOwnerKey(ownerKey)
      for (const file of files) {
        if (file.dirtyDraftContent === undefined || isHostBoundOpenFile(file)) {
          continue
        }
        const byPath = drafts.get(key) ?? new Map<string, PersistedOpenFile>()
        drafts.set(key, byPath)
        if (!byPath.has(file.filePath)) {
          byPath.set(file.filePath, { ...structuredClone(file), worktreeId: key })
        }
      }
    }
  }
  return Object.fromEntries([...drafts].map(([key, byPath]) => [key, [...byPath.values()]]))
}

/** Strip unsaved contents from the session sent to the server. */
export function withoutMiodMigrationDrafts(session: WorkspaceSessionState): WorkspaceSessionState {
  if (!session.openFilesByWorktree) {
    return session
  }
  return {
    ...session,
    openFilesByWorktree: Object.fromEntries(
      Object.entries(session.openFilesByWorktree).map(([key, files]) => [
        key,
        files.map(({ dirtyDraftContent: _draft, lastKnownDiskSignature: _base, ...file }) => file)
      ])
    )
  }
}
