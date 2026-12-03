import {
  planManagedMiodAutoUpdate,
  type ManagedMiodAutoUpdateSkip
} from './miod-managed-update-decision'
import { MiodCrashLoopError } from './miod-managed-crash-loop'
import { materializeMiodArtifact } from '../../miod/artifact-slots/miod-artifact-materializer'
import {
  MiodArtifactsUnavailableError,
  MiodHostUnsupportedError
} from '../../miod/diagnostics/miod-host-unavailable'
import { findIncompleteManagedMiodMigration } from './miod-managed-migration-status'
import { MIOD_ACTIVATION_FENCE_BUSY_CODE } from '../activation/miod-activation-fence-hold'
import { resolveLinkedMiodContext } from './miod-managed-runtime-context'
import { runManagedMiodUpdate } from './miod-runtime-maintenance'
import { withManagedMiodLifecycle } from './miod-managed-lifecycle'
import type { MiodUpdateDeferCode } from '../activation/miod-update-plan'
import { readLocalFullVersion } from '../install/remote-versioned-install'

export type ManagedMiodAutoUpdateOutcome =
  | { outcome: 'skipped'; reason: ManagedMiodAutoUpdateSkip }
  | { outcome: 'updated'; activeVersion: string }
  | { outcome: 'deferred'; code: string; reason: string }
  /** Candidate rejection or update failure; consult host state before assuming the incumbent serves. */
  | { outcome: 'failed'; reason: string }

const WAITING_CODES: ReadonlySet<string> = new Set<
  MiodUpdateDeferCode | typeof MIOD_ACTIVATION_FENCE_BUSY_CODE
>([
  MIOD_ACTIVATION_FENCE_BUSY_CODE,
  'miod_update_terminals_running',
  'miod_update_terminal_census_unavailable',
  'miod_update_strands_live_terminals',
  'miod_update_daemon_protocol_unverifiable',
  'miod_update_ends_in_process_terminals'
])

/** Temporary deferrals retry on later connects; interrupted activations require recovery. */
export function isWaitingMiodUpdateDeferral(code: string): boolean {
  return WAITING_CODES.has(code)
}

export async function autoUpdateManagedMiodEnvironment(
  userDataPath: string,
  args: {
    environmentId: string
    appVersion: string
    /** Read under the lifecycle lock to observe prior overlapping attempts. */
    failedBefore: () => boolean
    onUpdating: () => void
  }
): Promise<ManagedMiodAutoUpdateOutcome> {
  return await withManagedMiodLifecycle(userDataPath, args.environmentId, async (managed) => {
    // Restarting during migration would race cutover staging.
    if (findIncompleteManagedMiodMigration(userDataPath, managed.environment.id)) {
      return { outcome: 'skipped', reason: 'migrating' }
    }
    const context = await resolveLinkedMiodContext(managed.environment, managed.deployment)
    const candidateVersion = await bundledManagedMiodVersion(context.serverTarget)
    const plan = planManagedMiodAutoUpdate({
      record: context.activationRecord,
      candidateVersion,
      appVersion: args.appVersion,
      failedBefore: args.failedBefore()
    })
    if (plan.action === 'skip') {
      return { outcome: 'skipped', reason: plan.reason }
    }
    args.onUpdating()
    let lockedSkip: ManagedMiodAutoUpdateSkip | null = null
    try {
      const result = await runManagedMiodUpdate(userDataPath, managed, context, {
        // Another desktop may activate or stop a newer build during upload; recheck under the fence.
        admitRecord: (record) => {
          const locked = planManagedMiodAutoUpdate({
            record,
            candidateVersion,
            appVersion: args.appVersion,
            failedBefore: false
          })
          if (locked.action === 'update') {
            return null
          }
          lockedSkip = locked.reason
          return `Auto-update skipped under the host fence: ${locked.reason}.`
        }
      })
      if (lockedSkip) {
        return { outcome: 'skipped', reason: lockedSkip }
      }
      if (result.outcome !== 'deferred') {
        return { outcome: 'updated', activeVersion: result.activeVersion }
      }
      return isWaitingMiodUpdateDeferral(result.code)
        ? { outcome: 'deferred', code: result.code, reason: result.reason }
        : { outcome: 'failed', reason: result.reason }
    } catch (error) {
      // The host already runs this build; the brake's reason shows on its server status instead.
      if (error instanceof MiodCrashLoopError) {
        return { outcome: 'skipped', reason: 'current' }
      }
      return { outcome: 'failed', reason: error instanceof Error ? error.message : String(error) }
    }
  })
}

type MiodTarget = Parameters<typeof materializeMiodArtifact>[0]

// Packaged templates cannot change during this session; avoid repeated hashing.
const bundledVersions = new Map<MiodTarget, Promise<string | null>>()

/** This build's miod version for `target`; null when the build bundles none for it. */
export function bundledManagedMiodVersion(target: MiodTarget): Promise<string | null> {
  let version = bundledVersions.get(target)
  if (!version) {
    version = materializeMiodArtifact(target).then(readLocalFullVersion, (error: unknown) => {
      if (
        error instanceof MiodHostUnsupportedError ||
        error instanceof MiodArtifactsUnavailableError
      ) {
        return null
      }
      throw error
    })
    // A transient local failure must not stick for the session.
    version.catch(() => bundledVersions.delete(target))
    bundledVersions.set(target, version)
  }
  return version
}
