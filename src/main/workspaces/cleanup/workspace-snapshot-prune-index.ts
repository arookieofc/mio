import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import {
  sidecarSnapshotFile,
  withSidecarSnapshotQueue
} from '../../filesystem/sidecar-snapshot-file'

export type WorkspaceSnapshotPruneTarget = {
  worktreeId: string
  executionHostId?: ExecutionHostId
}

type WorkspaceSnapshotPruneTombstone = WorkspaceSnapshotPruneTarget & {
  prunedAt: number
}

function workspaceSnapshotPruneKey(worktreeId: string, executionHostId?: ExecutionHostId): string {
  return `${executionHostId ?? '*'}\0${worktreeId}`
}

function workspaceSnapshotPruneTargetKeys(
  targets: readonly WorkspaceSnapshotPruneTarget[]
): Set<string> {
  return new Set(
    targets.map(({ worktreeId, executionHostId }) =>
      workspaceSnapshotPruneKey(worktreeId, executionHostId)
    )
  )
}

function registerWorkspaceSnapshotPrunesForFile(
  tombstonesByFile: Map<string, Map<string, WorkspaceSnapshotPruneTombstone>>,
  file: string,
  targets: readonly WorkspaceSnapshotPruneTarget[]
): void {
  const tombstones = tombstonesByFile.get(file) ?? new Map()
  const prunedAt = Date.now()
  for (const { worktreeId, executionHostId } of targets) {
    tombstones.set(workspaceSnapshotPruneKey(worktreeId, executionHostId), {
      worktreeId,
      ...(executionHostId ? { executionHostId } : {}),
      prunedAt
    })
  }
  tombstonesByFile.set(file, tombstones)
}

export function createWorkspaceSnapshotPruner<Snapshot>({
  fileName,
  read,
  write,
  withoutRows,
  warning
}: {
  fileName: string
  read: (snapshotDirectory: string) => Promise<Snapshot | null>
  write: (file: string, snapshot: Snapshot) => Promise<void>
  withoutRows: (
    snapshot: Snapshot,
    matches: (row: WorkspaceSnapshotPruneTarget) => boolean
  ) => Snapshot
  warning: string
}) {
  const tombstonesByFile = new Map<string, Map<string, WorkspaceSnapshotPruneTombstone>>()

  async function pruneRows(
    snapshotDirectory: string,
    targets: readonly WorkspaceSnapshotPruneTarget[],
    registerTombstones: boolean
  ): Promise<void> {
    if (targets.length === 0) {
      return
    }
    const file = sidecarSnapshotFile(snapshotDirectory, fileName)
    const targetKeys = workspaceSnapshotPruneTargetKeys(targets)
    if (registerTombstones) {
      registerWorkspaceSnapshotPrunesForFile(tombstonesByFile, file, targets)
    }
    try {
      await withSidecarSnapshotQueue(file, async () => {
        const registered = tombstonesByFile.get(file)
        const coalescedTargetKeys = registerTombstones
          ? targetKeys
          : new Set([...targetKeys].filter((key) => registered?.has(key)))
        if (coalescedTargetKeys.size === 0) {
          return
        }
        const existing = await read(snapshotDirectory)
        if (!existing) {
          return
        }
        const next = withoutRows(
          existing,
          ({ worktreeId, executionHostId }) =>
            coalescedTargetKeys.has(workspaceSnapshotPruneKey(worktreeId, executionHostId)) ||
            coalescedTargetKeys.has(workspaceSnapshotPruneKey(worktreeId))
        )
        if (next !== existing) {
          await write(file, next)
        }
      })
    } catch (error) {
      console.warn(warning, error)
    }
  }

  return {
    // Mark removed worktrees before scheduling the durable rewrite.
    register(snapshotDirectory: string, targets: readonly WorkspaceSnapshotPruneTarget[]): void {
      if (targets.length > 0) {
        registerWorkspaceSnapshotPrunesForFile(
          tombstonesByFile,
          sidecarSnapshotFile(snapshotDirectory, fileName),
          targets
        )
      }
    },
    async prune(
      snapshotDirectory: string,
      targets: readonly WorkspaceSnapshotPruneTarget[]
    ): Promise<void> {
      await pruneRows(snapshotDirectory, targets, true)
    },
    // Flush only registered tombstones, preserving their original prune time.
    async finalize(
      snapshotDirectory: string,
      targets: readonly WorkspaceSnapshotPruneTarget[]
    ): Promise<void> {
      await pruneRows(snapshotDirectory, targets, false)
    }
  }
}
