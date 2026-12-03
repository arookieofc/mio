/** Persist journal, fence, then profile flush before remote calls. Crashes may leave a non-authoritative stale journal; a fence without a journal requires destination evidence before release. */
import { randomUUID } from 'node:crypto'
import { getManagedMiodFenceEnvironmentId } from '../../../shared/remote-runtime/ssh/managed-miod-ssh-owner'
import type { MiodMigrationBlocker } from '../../../shared/miod-migration/miod-migration-preflight'
import {
  MIOD_MIGRATION_SOURCE_CUTOVER_VERSION,
  type MiodMigrationSourceCutover
} from '../../../shared/miod-migration/miod-migration-source-cutover'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import { assertMiodMigrationRequestFits } from '../../managed-server/migration/catalog/miod-migration-request-budget'
import { createMiodMigrationManifest } from '../../persistence/migrating-miod-catalog/source/catalog/miod-migration-manifest-export'
import {
  findMiodMigrationSourceCutoverForTarget,
  removeMiodMigrationSourceCutover,
  writeMiodMigrationSourceCutover
} from '../../persistence/migrating-miod-catalog/cutover-journals/miod-migration-cutover-journal'
import {
  confirmMiodMigrationTerminalsUnderFence,
  type MiodMigrationTerminalVerdict
} from './miod-migration-terminal-gate'
import type { SshTargetMiodClaims } from '../targets/ssh-target-miod-claims'
import {
  isBlockingMiodMigrationBlocker,
  preflightMiodMigrationExport,
  type MiodMigrationPreflightStore
} from '../targets/ssh-target-miod-preflight'
import { miodMigrationRefusalReason } from '../../managed-server/migration/cutover/miod-migration-refusal-reason'
import {
  preservesMiodMigrationBridgedPanes,
  type MiodMigrationPaneLeasePredicate
} from './miod-migration-bridged-panes'

export const MIOD_MIGRATION_LEAVE_BEHIND_TERMINALS = 'miod_migration_leave_behind_terminals'
export const MIOD_MIGRATION_LEAVE_BEHIND_TERMINALS_REASON =
  'Move anyway needs every terminal on this host closed first, and Mio could not confirm they all exited. Close them, or end them on the host, then connect again.'

export type MiodMigrationFenceState =
  | { state: 'none' }
  | { state: 'fenced'; cutover: MiodMigrationSourceCutover }
  /** Empty-host deploys record provisioning intent instead of a migration journal. */
  | { state: 'owned-by-deploy'; environmentId: string }
  /** Unexplained ownership requires recovery, never automatic release. */
  | { state: 'fenced-unverifiable'; environmentId: string }
  /** Stale journals grant no staging authority. */
  | { state: 'stale-journal'; cutover: MiodMigrationSourceCutover }

/** Throws when the journal cannot be read: an unreadable record keeps the host fenced. */
export function resolveMiodMigrationFence(
  userDataPath: string,
  target: SshTarget
): MiodMigrationFenceState {
  const cutover = findMiodMigrationSourceCutoverForTarget(userDataPath, target.id)
  const ownerEnvironmentId = getManagedMiodFenceEnvironmentId(target)
  if (cutover) {
    return ownerEnvironmentId === cutover.destinationEnvironmentId &&
      target.generation === cutover.sshTargetGeneration
      ? { state: 'fenced', cutover }
      : { state: 'stale-journal', cutover }
  }
  if (!ownerEnvironmentId) {
    return { state: 'none' }
  }
  return target.miodProvisioning
    ? { state: 'owned-by-deploy', environmentId: ownerEnvironmentId }
    : { state: 'fenced-unverifiable', environmentId: ownerEnvironmentId }
}

export type MiodMigrationFenceResult =
  | { outcome: 'fenced'; cutover: MiodMigrationSourceCutover; resumed: boolean }
  | {
      outcome: 'refused'
      verdict: 'live' | 'unverifiable'
      code: string
      reason: string
      blockers?: MiodMigrationBlocker[]
    }

export async function fenceMiodMigrationSource(args: {
  userDataPath: string
  store: MiodMigrationPreflightStore
  claims: SshTargetMiodClaims
  targetId: string
  destinationEnvironmentId: string
  destinationName: string
  terminalProof: MiodMigrationTerminalVerdict
  isBridgedPaneLease?: MiodMigrationPaneLeasePredicate
  now?: () => Date
  signal?: AbortSignal
}): Promise<MiodMigrationFenceResult> {
  const target = args.store.getSshTarget(args.targetId)
  if (!target) {
    return refuse('unverifiable', 'miod_migration_target_not_found', 'The SSH host is gone.')
  }
  const existing = resolveMiodMigrationFence(args.userDataPath, target)
  if (existing.state === 'fenced') {
    return existing.cutover.destinationEnvironmentId === args.destinationEnvironmentId
      ? { outcome: 'fenced', cutover: existing.cutover, resumed: true }
      : refuse('live', 'miod_migration_in_progress', 'Another migration holds this SSH host.')
  }
  if (existing.state !== 'none') {
    return refuse(
      'unverifiable',
      `miod_migration_${existing.state.replaceAll('-', '_')}`,
      fenceStateReason(existing)
    )
  }
  const proof = args.terminalProof
  if (proof.verdict !== 'exited' && proof.verdict !== 'bridged') {
    return refuse(proof.verdict, 'miod_migration_terminals', proof.reason)
  }
  const preflight = preflightMiodMigrationExport(
    args.store,
    target.id,
    undefined,
    proof.verdict === 'bridged' ? proof.bridgedPtyIds : []
  )
  if (!preflight.claimable) {
    return {
      ...refuse(
        // Only a proven blocker reads live; one that is merely unanswered stays unverifiable.
        preflight.blockers
          .filter(isBlockingMiodMigrationBlocker)
          .every((blocker) => blocker.category === 'live-or-unverifiable')
          ? 'unverifiable'
          : 'live',
        'miod_migration_preflight_blocked',
        miodMigrationRefusalReason(preflight.blockers)
      ),
      blockers: preflight.blockers
    }
  }
  const generation = args.claims.ensureGeneration(target.id)
  const now = (args.now ?? (() => new Date()))().toISOString()
  const manifest = createMiodMigrationManifest(
    args.store,
    { ...target, generation },
    { migrationId: randomUUID(), destinationEnvironmentId: args.destinationEnvironmentId }
  )
  if (
    proof.verdict === 'bridged' &&
    target.managedServerLeaveBehind &&
    !preservesMiodMigrationBridgedPanes(
      manifest.payload,
      args.store.getSshRemotePtyLeases(target.id),
      proof.bridgedPtyIds,
      args.isBridgedPaneLease
    )
  ) {
    return refuse(
      proof.relayVerdict,
      MIOD_MIGRATION_LEAVE_BEHIND_TERMINALS,
      MIOD_MIGRATION_LEAVE_BEHIND_TERMINALS_REASON
    )
  }
  // Reject before journaling so an unsendable manifest cannot pin the fence.
  assertMiodMigrationRequestFits({ manifest })
  const cutover: MiodMigrationSourceCutover = {
    version: MIOD_MIGRATION_SOURCE_CUTOVER_VERSION,
    migrationId: manifest.migrationId,
    phase: 'source-fenced',
    startedAt: now,
    updatedAt: now,
    destinationEnvironmentId: args.destinationEnvironmentId,
    destinationName: args.destinationName,
    sshTargetId: target.id,
    sshTargetGeneration: generation,
    manifestSha256: manifest.manifestSha256,
    provenPtyIds: proof.verdict === 'exited' ? proof.provenPtyIds : [],
    ...(proof.verdict === 'bridged' ? { bridgedPtyIds: proof.bridgedPtyIds } : {}),
    // Capture before commit; this journaled export is the evidence of what the destination receives.
    manifest
  }
  writeMiodMigrationSourceCutover(args.userDataPath, cutover)
  args.claims.fenceForMigration(target.id, args.destinationEnvironmentId, generation)
  await args.claims.flush(args.signal)
  // Recheck under fence for terminals started after the original proof.
  const underFence = confirmMiodMigrationTerminalsUnderFence(
    args.store,
    target.id,
    args.terminalProof
  )
  if (underFence.verdict !== 'exited' && underFence.verdict !== 'bridged') {
    await releaseUnstagedFence(args, cutover)
    return refuse(underFence.verdict, 'miod_migration_terminals', underFence.reason)
  }
  return { outcome: 'fenced', cutover, resumed: false }
}

type FenceReleaseArgs = { userDataPath: string; claims: SshTargetMiodClaims; signal?: AbortSignal }

async function releaseUnstagedFence(
  args: FenceReleaseArgs,
  cutover: MiodMigrationSourceCutover
): Promise<void> {
  if (cutover.phase !== 'source-fenced') {
    throw new Error('miod_migration_fence_release_after_stage')
  }
  await releaseMiodMigrationFence(args, cutover)
}

/** Drop owner before journal so an interrupted release leaves a harmless stale journal, never unexplained ownership. */
export async function releaseMiodMigrationFence(
  args: FenceReleaseArgs,
  cutover: MiodMigrationSourceCutover
): Promise<void> {
  args.claims.release(cutover.sshTargetId, cutover.destinationEnvironmentId)
  await args.claims.flush(args.signal)
  removeMiodMigrationSourceCutover(args.userDataPath, cutover.migrationId)
}

/** Unregistered destinations could stage nothing; registered destinations must prove durable abort instead. */
export async function releaseUndeployedMigrationFence(args: {
  userDataPath: string
  claims: SshTargetMiodClaims
  targetId: string
  isDestinationRegistered: (environmentId: string) => boolean | Promise<boolean>
  signal?: AbortSignal
}): Promise<'released' | 'none'> {
  const cutover = findMiodMigrationSourceCutoverForTarget(args.userDataPath, args.targetId)
  if (!cutover) {
    return 'none'
  }
  if (await args.isDestinationRegistered(cutover.destinationEnvironmentId)) {
    throw new Error('miod_migration_destination_registered')
  }
  await releaseUnstagedFence(args, cutover)
  return 'released'
}

function fenceStateReason(state: MiodMigrationFenceState): string {
  switch (state.state) {
    case 'owned-by-deploy':
      return 'Mio already runs on this SSH host.'
    case 'fenced-unverifiable':
      return 'This SSH host is held for a migration whose record is missing. Recover it from this host’s Mio server first.'
    case 'stale-journal':
      return 'A migration record names this SSH host but its fence is gone. Resolve that migration first.'
    case 'fenced':
    case 'none':
      return 'This SSH host is not in a state a migration can start from.'
  }
}

function refuse(
  verdict: 'live' | 'unverifiable',
  code: string,
  reason: string
): Extract<MiodMigrationFenceResult, { outcome: 'refused' }> {
  return { outcome: 'refused', verdict, code, reason }
}
