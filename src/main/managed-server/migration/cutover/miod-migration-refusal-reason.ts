import type {
  MiodMigrationBlocker,
  MiodMigrationDependencyKind
} from '../../../../shared/miod-migration/miod-migration-preflight'

const DEPENDENCY_WORDS: Record<MiodMigrationDependencyKind, string> = {
  'saved-port-forward': 'saved port forwards',
  'terminal-lease': 'terminals still running',
  'terminal-recovery': 'terminals waiting to reconnect',
  'workspace-session': 'saved tabs and panes',
  'worktree-metadata': 'saved workspace details',
  'worktree-lineage': 'workspace history',
  'workspace-lineage': 'workspace history',
  'sparse-preset': 'sparse checkout presets',
  'retired-worktree-name': 'retired workspace names',
  automation: 'automations',
  'automation-run': 'automation runs',
  'mobile-tab-selection': 'mobile tab selections',
  'ui-routing': 'sidebar settings'
}

function blockerWords(blocker: MiodMigrationBlocker): string[] {
  switch (blocker.code) {
    case 'miod_migration_target_not_found':
      return ['the host is no longer saved']
    case 'miod_migration_target_owned':
      return ['another server holds it']
    case 'miod_migration_owner_unrecorded':
      return ['its server record is missing']
    case 'miod_migration_direct_ssh_terminal_leases':
      return [
        `terminals still running (${blocker.terminalLeases.length}): close them, or end them on the host`
      ]
    case 'miod_migration_dependent_state':
      return blocker.dependencies.map(({ kind, count, names }) =>
        names?.length
          ? `${DEPENDENCY_WORDS[kind]} (${names.join('; ')})`
          : `${DEPENDENCY_WORDS[kind]} (${count})`
      )
    case 'miod_migration_dependency_unverifiable':
      return [
        `saved state Mio could not read (${blocker.sources.map((kind) => DEPENDENCY_WORDS[kind]).join(', ')})`
      ]
    case 'miod_migration_direct_ssh_repositories':
    case 'miod_migration_direct_ssh_folder_workspaces':
    case 'miod_migration_saved_port_forwards':
      // These move with the host or stay behind; they never refuse a conversion.
      return []
  }
}

export function miodMigrationRefusalReason(blockers: readonly MiodMigrationBlocker[]): string {
  const words = [...new Set(blockers.flatMap(blockerWords))]
  return words.length > 0
    ? `This SSH host cannot move yet: ${words.join(', ')}.`
    : 'This SSH host cannot move yet.'
}
