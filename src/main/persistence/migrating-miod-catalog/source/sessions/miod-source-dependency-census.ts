import type { MiodMigrationManifest } from '../../../../../shared/miod-migration/miod-migration-manifest'
import {
  MIOD_MIGRATION_DEPENDENCY_KINDS,
  type MiodMigrationDependencyKind
} from '../../../../../shared/miod-migration/miod-migration-preflight'
import type { PersistedState } from '../../../../../shared/mio-profiles/persisted-state-types'
import type { TerminalScrollbackSnapshotStorage } from '../../../../pty/scrollback/terminal-scrollback-snapshots'
import {
  inspectMiodMigrationSourceSessions,
  type MiodMigrationSourceSessionInspection
} from './miod-source-session-dependencies'
import {
  collectMiodMigrationSourceDormantState,
  miodMigrationLeavesBehind
} from '../dormancy/miod-source-dormant-state'
import {
  createMiodMigrationSourceScope,
  miodMigrationOwnerMatchesScope,
  miodMigrationPartitionScope,
  type MiodMigrationSourceScope
} from '../catalog/miod-source-scope'
import { paneBelongsToTabs } from '../../../../../shared/workspace-session/workspace-session-pane-ownership'

export type MiodMigrationSourceDependencyCensus = {
  totalCount: number
  counts: Record<MiodMigrationDependencyKind, number>
  /** Blocker names and remedies where available. */
  names?: Partial<Record<MiodMigrationDependencyKind, string[]>>
}

export function collectMiodMigrationUntransferredDependencyCensus(
  state: PersistedState,
  manifest: MiodMigrationManifest,
  storage?: TerminalScrollbackSnapshotStorage
): MiodMigrationSourceDependencyCensus {
  const scope = createMiodMigrationSourceScope({
    source: manifest.source,
    catalog: manifest.payload,
    repos: state.repos
  })
  const sessions = inspectMiodMigrationSourceSessions(state, {
    hostId: scope.hostId,
    ownerMatches: (ownerKey, partitionHostId) =>
      miodMigrationOwnerMatchesScope(ownerKey, miodMigrationPartitionScope(scope, partitionHostId))
  })
  const dormant = collectMiodMigrationSourceDormantState(
    state,
    manifest.source,
    manifest.payload,
    storage,
    manifest.destinationEnvironmentId
  )
  const counts: Record<MiodMigrationDependencyKind, number> = {
    ...dormant.blockedCounts,
    'terminal-lease': state.sshRemotePtyLeases.filter(
      (lease) => lease.targetId === scope.targetId && lease.state !== 'terminated'
    ).length,
    // Retained recoveries can stay behind; the terminal gate still requires exit.
    'terminal-recovery': miodMigrationLeavesBehind(state, scope.targetId)
      ? 0
      : countTerminalRecoveryState(state, scope, sessions)
  }
  return {
    counts,
    totalCount: MIOD_MIGRATION_DEPENDENCY_KINDS.reduce((total, kind) => total + counts[kind], 0),
    names: {
      ...(dormant.blockedSessionItems.length > 0
        ? { 'workspace-session': dormant.blockedSessionItems }
        : {}),
      ...(dormant.runningAutomationItems.length > 0
        ? { 'automation-run': dormant.runningAutomationItems }
        : {})
    }
  }
}

// The terminal gate proves recovery leases exited; hook aliases add no independent terminal ownership.
function countTerminalRecoveryState(
  state: PersistedState,
  scope: MiodMigrationSourceScope,
  sessions: MiodMigrationSourceSessionInspection
): number {
  return state.migrationUnsupportedPtyEntries.filter(
    (entry) =>
      miodMigrationOwnerMatchesScope(entry.worktreeId, scope) ||
      (entry.tabId ? sessions.tabIds.has(entry.tabId) : false) ||
      sessions.ptyIds.has(entry.ptyId) ||
      (entry.paneKey ? paneBelongsToTabs(entry.paneKey, sessions.tabIds) : false)
  ).length
}
