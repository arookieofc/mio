/** Persist journals in owner-only profile sidecars: older profile schemas drop unknown fields but retain fences, so an in-profile journal could vanish on downgrade. Unreadable journals fail closed. */
import {
  MAX_MIOD_MIGRATION_SOURCE_CUTOVERS,
  isRetainedMiodMigrationSourceCutover,
  parseMiodMigrationSourceCutover,
  type MiodMigrationSourceCutover
} from '../../../../shared/miod-migration/miod-migration-source-cutover'
import {
  createMigrationJournalDirectory,
  orderMigrationJournalChain
} from './migration-journal-directory'

class MiodMigrationCutoverJournalUnreadableError extends Error {
  constructor(detail: string) {
    super(`The migration journal cannot be read, so the SSH host stays fenced: ${detail}`)
    this.name = 'MiodMigrationCutoverJournalUnreadableError'
  }
}

type JournalChangeListener = (userDataPath: string) => void
let journalChangeListener: JournalChangeListener | null = null

export function setMiodMigrationJournalChangeListener(
  listener: JournalChangeListener | null
): void {
  journalChangeListener = listener
}

const journals = createMigrationJournalDirectory({
  directoryName: 'miod-migration-cutovers',
  // A manifest carries catalog rows and dormant session state, never scrollback bytes.
  maxFileBytes: 16 * 1024 * 1024,
  parse: parseMiodMigrationSourceCutover,
  unreadable: (detail) => new MiodMigrationCutoverJournalUnreadableError(detail),
  onChange: (userDataPath) => journalChangeListener?.(userDataPath)
})

export function miodMigrationCutoverJournalDirectory(userDataPath: string): string {
  return journals.directory(userDataPath)
}

/** Never skip an unreadable or untrusted journal. */
export function listMiodMigrationSourceCutovers(
  userDataPath: string
): MiodMigrationSourceCutover[] {
  return journals.list(userDataPath)
}

export function findMiodMigrationSourceCutoverForTarget(
  userDataPath: string,
  sshTargetId: string
): MiodMigrationSourceCutover | null {
  const chain = listMiodMigrationCutoverChainForTarget(userDataPath, sshTargetId)
  return chain.at(-1) ?? null
}

/** Oldest first; throws unless the target's journals form one chain of delta moves. */
export function listMiodMigrationCutoverChainForTarget(
  userDataPath: string,
  sshTargetId: string
): MiodMigrationSourceCutover[] {
  const matches = listMiodMigrationSourceCutovers(userDataPath).filter(
    (cutover) => cutover.sshTargetId === sshTargetId
  )
  return orderMigrationJournalChain(
    matches,
    (detail) => new MiodMigrationCutoverJournalUnreadableError(detail),
    `SSH target ${sshTargetId}`
  )
}

/** Flush before returning so later fence writes always have a durable journal. */
export function writeMiodMigrationSourceCutover(
  userDataPath: string,
  cutover: MiodMigrationSourceCutover
): void {
  const parsed = parseMiodMigrationSourceCutover(cutover)
  const existing = listMiodMigrationSourceCutovers(userDataPath)
  // Finished retained cutovers can wait two releases; only in-flight journals count toward the bound.
  const inFlight = existing.filter(
    (entry) => entry.phase !== 'source-retired' && !isRetainedMiodMigrationSourceCutover(entry)
  )
  if (
    !existing.some((entry) => entry.migrationId === parsed.migrationId) &&
    inFlight.length >= MAX_MIOD_MIGRATION_SOURCE_CUTOVERS
  ) {
    throw new Error('miod_migration_cutover_capacity_exceeded')
  }
  journals.write(userDataPath, parsed)
}

export function removeMiodMigrationSourceCutover(userDataPath: string, migrationId: string): void {
  journals.remove(userDataPath, migrationId)
}

export function removeMiodMigrationJournalsForDestination(
  userDataPath: string,
  sshTargetId: string,
  environmentId: string
): void {
  for (const cutover of listMiodMigrationSourceCutovers(userDataPath)) {
    if (cutover.sshTargetId === sshTargetId && cutover.destinationEnvironmentId === environmentId) {
      removeMiodMigrationSourceCutover(userDataPath, cutover.migrationId)
    }
  }
}
