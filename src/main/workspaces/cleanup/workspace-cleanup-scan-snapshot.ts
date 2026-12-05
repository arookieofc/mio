import {
  WORKSPACE_CLEANUP_CLASSIFIER_VERSION,
  type WorkspaceCleanupCandidate,
  type WorkspaceCleanupScanResult
} from '../../../shared/workspace-cleanup/workspace-cleanup'
import {
  readSidecarSnapshot,
  sidecarSnapshotFile,
  withSidecarSnapshotQueue,
  writeSidecarSnapshot
} from '../../filesystem/sidecar-snapshot-file'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import {
  registerWorkspaceSnapshotPrunesForFile,
  workspaceSnapshotPruneKey,
  workspaceSnapshotPruneTargetKeys,
  type WorkspaceSnapshotPruneTarget,
  type WorkspaceSnapshotPruneTombstone
} from './workspace-snapshot-prune-index'

const SNAPSHOT_FILE_NAME = 'mio-workspace-cleanup-scan.json'
const SNAPSHOT_VERSION = 3

export type WorkspaceCleanupScanSnapshotPruneTarget = WorkspaceSnapshotPruneTarget

const prunedWorkspacesByFile = new Map<string, Map<string, WorkspaceSnapshotPruneTombstone>>()

type PersistedWorkspaceCleanupScanSnapshot = {
  version: number
  argsFingerprint: string
  result: WorkspaceCleanupScanResult
}

/** Classifier changes invalidate cached tiers and blockers. */
export function workspaceCleanupScanSnapshotFingerprint(): string {
  return `classifier:${WORKSPACE_CLEANUP_CLASSIFIER_VERSION}|includeAllWorkspaces`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPersistableCandidate(value: unknown): value is WorkspaceCleanupCandidate {
  if (!isRecord(value)) {
    return false
  }
  return (
    typeof value.worktreeId === 'string' &&
    typeof value.repoId === 'string' &&
    typeof value.fingerprint === 'string' &&
    (value.connectionId === null || typeof value.connectionId === 'string') &&
    typeof value.executionHostId === 'string' &&
    Array.isArray(value.reasons) &&
    Array.isArray(value.blockers) &&
    isRecord(value.git) &&
    isRecord(value.localContext)
  )
}

function parseSnapshot(parsed: unknown): WorkspaceCleanupScanResult | null {
  if (!isRecord(parsed)) {
    return null
  }
  if (parsed.version !== SNAPSHOT_VERSION) {
    return null
  }
  if (parsed.argsFingerprint !== workspaceCleanupScanSnapshotFingerprint()) {
    return null
  }
  const result = parsed.result
  if (!isRecord(result)) {
    return null
  }
  if (
    typeof result.scannedAt !== 'number' ||
    !Array.isArray(result.candidates) ||
    !Array.isArray(result.errors) ||
    !result.candidates.every(isPersistableCandidate)
  ) {
    return null
  }
  return result as unknown as WorkspaceCleanupScanResult
}

export async function readWorkspaceCleanupScanSnapshot(
  snapshotDirectory: string
): Promise<WorkspaceCleanupScanResult | null> {
  try {
    return parseSnapshot(
      await readSidecarSnapshot(sidecarSnapshotFile(snapshotDirectory, SNAPSHOT_FILE_NAME))
    )
  } catch {
    return null
  }
}

async function writeSnapshot(file: string, result: WorkspaceCleanupScanResult): Promise<void> {
  await writeSidecarSnapshot(file, {
    version: SNAPSHOT_VERSION,
    argsFingerprint: workspaceCleanupScanSnapshotFingerprint(),
    result
  } satisfies PersistedWorkspaceCleanupScanSnapshot)
}

/** Register anti-resurrection tombstones without scheduling a sidecar rewrite. */
export function registerWorkspaceCleanupScanSnapshotPruneTombstones(
  snapshotDirectory: string,
  targets: readonly WorkspaceCleanupScanSnapshotPruneTarget[]
): void {
  if (targets.length === 0) {
    return
  }
  registerWorkspaceSnapshotPrunesForFile(
    prunedWorkspacesByFile,
    sidecarSnapshotFile(snapshotDirectory, SNAPSHOT_FILE_NAME),
    targets
  )
}

async function pruneWorkspaceCleanupScanSnapshotsWithRegisteredTombstones(
  snapshotDirectory: string,
  targets: readonly WorkspaceCleanupScanSnapshotPruneTarget[],
  registerTombstones: boolean
): Promise<void> {
  if (targets.length === 0) {
    return
  }
  const file = sidecarSnapshotFile(snapshotDirectory, SNAPSHOT_FILE_NAME)
  const targetKeys = workspaceSnapshotPruneTargetKeys(targets)
  if (registerTombstones) {
    registerWorkspaceSnapshotPrunesForFile(prunedWorkspacesByFile, file, targets)
  }
  try {
    await withSidecarSnapshotQueue(file, async () => {
      const registered = prunedWorkspacesByFile.get(file)
      const coalescedTargetKeys = registerTombstones
        ? targetKeys
        : new Set([...targetKeys].filter((key) => registered?.has(key)))
      if (coalescedTargetKeys.size === 0) {
        return
      }
      const existing = await readWorkspaceCleanupScanSnapshot(snapshotDirectory)
      if (!existing) {
        return
      }
      const candidates = existing.candidates.filter(
        (candidate) =>
          !coalescedTargetKeys.has(
            workspaceSnapshotPruneKey(candidate.worktreeId, candidate.executionHostId)
          ) && !coalescedTargetKeys.has(workspaceSnapshotPruneKey(candidate.worktreeId))
      )
      if (candidates.length === existing.candidates.length) {
        return
      }
      await writeSnapshot(file, { ...existing, candidates })
    })
  } catch (error) {
    console.warn('[workspace-cleanup] failed to prune scan snapshot:', error)
  }
}

export async function pruneWorkspaceCleanupScanSnapshots(
  snapshotDirectory: string,
  targets: readonly WorkspaceCleanupScanSnapshotPruneTarget[]
): Promise<void> {
  await pruneWorkspaceCleanupScanSnapshotsWithRegisteredTombstones(snapshotDirectory, targets, true)
}

/** Flush only tombstones still active for this batch, preserving their original prune time. */
export async function finalizeWorkspaceCleanupScanSnapshotPrunes(
  snapshotDirectory: string,
  targets: readonly WorkspaceCleanupScanSnapshotPruneTarget[]
): Promise<void> {
  await pruneWorkspaceCleanupScanSnapshotsWithRegisteredTombstones(
    snapshotDirectory,
    targets,
    false
  )
}

export async function pruneWorkspaceCleanupScanSnapshot(
  snapshotDirectory: string,
  worktreeId: string,
  executionHostId?: ExecutionHostId
): Promise<void> {
  await pruneWorkspaceCleanupScanSnapshots(snapshotDirectory, [{ worktreeId, executionHostId }])
}
