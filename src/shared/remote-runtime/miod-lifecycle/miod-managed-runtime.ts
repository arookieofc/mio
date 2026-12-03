import type { PublicKnownRuntimeEnvironment } from '../host-catalog/runtime-environments'
import type { MiodTerminalCensus } from './miod-terminal-census'
import type { MiodMigrationBlocker } from '../../miod-migration/miod-migration-preflight'
import type { MiodMigrationSourceCutoverPhase } from '../../miod-migration/miod-migration-source-cutover'
import type { MiodDaemonRetirementVerdict } from './miod-stop-request'
import type { SshManagedServerLinkedProject } from '../ssh/ssh-types'
import type { MiodStaleLockEvidence } from './miod-stale-lock-reclaim'

export const MIOD_MANAGED_REMOTE_PORT = 6_768

/** Refused because terminals are, or may be, still running on the host. */
export type MiodManagedRefusal = {
  outcome: 'refused'
  verdict: 'live' | 'unverifiable'
  code: string
  reason: string
  /** Only saved state blocks, which a confirmed "Move anyway" leaves on this desktop. */
  canLeaveBehind?: true
}

export type MiodManagedDeferral = {
  outcome: 'deferred'
  candidateVersion: string
  code: string
  reason: string
  /** False when force cannot make the rejected lifecycle transition safe. */
  forceable?: boolean
}

/** The one deferral Update anyway may pass: counted terminals the daemon carries across. */
export const MIOD_UPDATE_TERMINALS_RUNNING_CODE = 'miod_update_terminals_running'

/** Deferrals over a census no daemon answered; force passes them only once the candidate proves no daemon is running. */
const MIOD_UPDATE_UNCOUNTED_TERMINALS_CODES: ReadonlySet<string> = new Set([
  'miod_update_terminal_census_unavailable',
  'miod_update_daemon_protocol_unverifiable'
])

/** Forcing these may end terminals the server runs itself, so the user confirms that first. */
export function isMiodUncountedTerminalsDeferral(code: string): boolean {
  return MIOD_UPDATE_UNCOUNTED_TERMINALS_CODES.has(code)
}

/** Update anyway passes counted live-terminal deferrals, preserves version admission, and requires the confirmed incumbent build. */
export type MiodManagedPastLiveTerminals = {
  incumbentVersion: string | null
  /** The terminal count was unknown; the user accepted that terminals the server runs itself end. */
  uncounted?: true
}

export type MiodManagedDeployResult =
  | {
      outcome: 'created' | 'updated' | 'already-current'
      environment: PublicKnownRuntimeEnvironment
      activeVersion: string
    }
  | MiodManagedDeferral

export type MiodManagedRollbackResult =
  | {
      outcome: 'rolled-back'
      environment: PublicKnownRuntimeEnvironment
      activeVersion: string
      discarded: string[]
    }
  | { outcome: 'refused' | 'failed'; code: string; reason: string }

/** A recovery that needs the operator to accept restoring a snapshot over changed state. */
export const MIOD_RECOVERY_CHANGED_STATE_CODE = 'miod_recovery_changed_state'

export type MiodManagedRecoveryResult =
  | { outcome: 'none' }
  | { outcome: 'pending'; code: string; reason: string }
  | {
      outcome: 'recovered'
      resolution: 'committed' | 'restored-incumbent'
      activeVersion: string | null
      environment: PublicKnownRuntimeEnvironment
    }
  | MiodManagedRefusal

/** Only a proven `exited` unlinks the server locally; anything less keeps it linked. */
export type MiodManagedStopResult =
  | {
      outcome: 'unlinked'
      verdict: 'exited'
      environmentId: string
      sshTargetId: string
      stoppedVersion: string | null
      retirement: MiodDaemonRetirementVerdict | null
    }
  | MiodManagedRefusal

/** Refuse restart with live or unverifiable terminals: the daemon outlives miod and retains its inherited environment. */
export type MiodManagedRestartResult =
  | { outcome: 'restarted'; environmentId: string }
  | { outcome: 'terminals-running'; liveSessions: number | null }
  | { outcome: 'not-restarted'; reason: string }

/** A dry run, or a confirmation pinned to the lock record that dry run showed. */
export type MiodManagedStaleLockReclaimRequest = { yes: false } | { yes: true; expectNonce: string }

/** `miod --reclaim-stale-lock` run on a managed host's active slot (#32177). */
export type MiodManagedStaleLockReclaimResult =
  | {
      status: 'none' | 'eligible' | 'refused'
      message: string
      lockPath: string
      evidence?: MiodStaleLockEvidence
    }
  /** `notRestarted` says why the server did not start again once its lock was cleared. */
  | {
      status: 'reclaimed'
      environmentId: string
      message: string
      lockPath: string
      /** The record the reclaim acted on. */
      evidence?: MiodStaleLockEvidence
      notRestarted?: string
    }
  /** No remote reclaim occurred. reclaimWithoutPin requires manual reclaim because the host cannot pin confirmation;
   * otherwise lockPath names the lock to delete manually. */
  | { status: 'unsupported'; message: string; lockPath?: string; reclaimWithoutPin?: true }
  /** The slot runs the command but gave no answer this client understands; nothing is known. */
  | { status: 'no-answer'; message: string }
  /** Another lifecycle step holds the host; nothing changed. */
  | { status: 'busy'; message: string }

/** Forget only unlinks this desktop; an unreachable server may still run, so its verdict remains unverifiable. */
export type MiodManagedForgetResult =
  | {
      outcome: 'forgotten'
      verdict: 'unverifiable'
      environmentId: string
      /** Absent for a WSL host, which Mio reaches without SSH. */
      sshTargetId?: string
    }
  | MiodManagedRefusal

export type MiodManagedCancelStopResult =
  | { outcome: 'none' }
  /** The stop was withdrawn before miod acted on it; the server keeps serving. */
  | { outcome: 'canceled'; activeVersion: string }
  /** miod had already exited; finish with stop to unlink the server. */
  | { outcome: 'already-stopped' }
  | MiodManagedRefusal

export type MiodManagedRuntimeStatus = {
  environmentId: string
  sshTargetId: string
  activeVersion: string | null
  previousVersion: string | null
  activatedAt: string | null
  rollbackAvailable: boolean
  recovery:
    | {
        operation: 'activate'
        phase: 'prepared' | 'incumbent-stopped' | 'snapshot-captured' | 'candidate-ready'
        version: string
        startedAt: string
      }
    | {
        operation: 'rollback'
        phase:
          | 'prepared'
          | 'incumbent-stopped'
          | 'rescue-captured'
          | 'rollback-state-restored'
          | 'target-ready'
        version: string
        startedAt: string
      }
    | {
        operation: 'decommission'
        phase: 'prepared' | 'stop-dispatched' | 'process-exited'
        version: string
        startedAt: string
      }
    | null
  /** Terminals the daemon runs; `null` counts are unverifiable and block updates and stops. */
  terminals: MiodTerminalCensus
  /** An unfinished dormant migration into this server; a rollback is refused while it runs. */
  migration: {
    migrationId: string
    phase: MiodMigrationSourceCutoverPhase
    startedAt: string
  } | null
  /** The last update this client deferred for this server, cleared once one goes through. */
  deferredUpdate: (MiodManagedDeferral & { deferredAt: string }) | null
  /** The Mio release that activated `activeVersion`; absent when unknown or from older desktops. */
  activeAppVersion?: string | null
  /** This desktop's bundled build when Update would move the host to it; absent from older desktops. */
  availableUpdate?: string | null
}

export type MiodManagedConversionResult =
  | {
      /** Committed on the server and retired from the SSH host. */
      outcome: 'converted'
      environment: PublicKnownRuntimeEnvironment
      migrationId: string
      /** Projects the server already held, so this desktop's own state for them did not move. */
      linkedProjects?: SshManagedServerLinkedProject[]
      /** Moved automations the server would not re-enable; they stay off there. */
      automationsLeftDisabled?: number
    }
  | MiodManagedDeferral
  | MiodManagedRefusal

export type MiodManagedPendingMigrationRow = {
  migrationId: string
  environmentId: string
  name: string
  sshTargetId: string
  phase: MiodMigrationSourceCutoverPhase
  startedAt: string
}

export type MiodDeltaMoveRow = {
  kind: 'repository' | 'folder-workspace' | 'project-group'
  id: string
  label: string
}

/** What moving a host's newer projects would add, and what the server will keep as it is. */
export type MiodDeltaMovePreview = {
  sshTargetId: string
  environmentId: string
  added: MiodDeltaMoveRow[]
  /** Projects an older build changed or removed; the server keeps its own copy of these. */
  notReflected: { edited: MiodDeltaMoveRow[]; removed: MiodDeltaMoveRow[] }
  blockers: MiodMigrationBlocker[]
}

export type MiodDeltaMoveResult =
  | { outcome: 'moved'; migrationId: string }
  | { outcome: 'refused'; code: string; reason: string; blockers?: MiodMigrationBlocker[] }
