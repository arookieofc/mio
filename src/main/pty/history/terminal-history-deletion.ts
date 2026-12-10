import { basename, join } from 'node:path'
import { existsSync, mkdirSync, renameSync } from 'node:fs'
import { deleteFishHistoryFile, resolveFishHistoryDir } from './fish-history-session'
import { readHistoryMeta } from './terminal-history'
import { getHistoryRoot, listWslHistoryRoots } from './terminal-history-paths'
import { hashWorktreeId } from './terminal-history-id'
import {
  getPendingDeleteRoot,
  pendingFishHistoryDeletions,
  scheduleHistoryTreeRemoval,
  wslDistroForHistoryRoot
} from './terminal-history-removal-queue'

export {
  cancelPendingHistoryTreeRemovalRetries,
  flushPendingWorktreeHistoryDeletions,
  HISTORY_TREE_REMOVAL_RETRY_DELAYS_MS,
  MAX_PENDING_HISTORY_TREE_REMOVALS,
  scheduleAllPendingHistoryTreeRemovals,
  schedulePendingHistoryTreeRemovals
} from './terminal-history-removal-queue'

// Rename first so the caller never recursively walks the live tree.
function tombstoneHistoryTree(dir: string, historyRoot: string): string | null {
  if (!existsSync(dir)) {
    return null
  }
  const pendingRoot = getPendingDeleteRoot(historyRoot)
  try {
    mkdirSync(pendingRoot, { recursive: true })
    const tombstone = join(
      pendingRoot,
      `${basename(dir)}.${Date.now()}.${Math.random().toString(16).slice(2)}`
    )
    renameSync(dir, tombstone)
    return tombstone
  } catch (err) {
    console.warn(
      `[pty:history] Failed to tombstone history dir: ${err instanceof Error ? err.message : String(err)}`
    )
    // Never remove the live path asynchronously: a recreated worktree may already own it.
    return null
  }
}

/** Returns false if tombstoning fails; leave the live tree for a later GC pass. */
export function scheduleWorktreeHistoryTreeDeletion(dir: string, historyRoot: string): boolean {
  // Read metadata before renaming; fish stores its history outside this tree.
  const meta = readHistoryMeta(dir)
  const wslDistro = wslDistroForHistoryRoot(historyRoot)
  if (meta?.fishSession && !wslDistro) {
    // Old metadata lacks the spawn-time directory; fall back to this process's fish data dir.
    const fishDeletion = deleteFishHistoryFile(meta.fishSession, [
      ...(meta.fishHistoryDir ? [meta.fishHistoryDir] : []),
      resolveFishHistoryDir()
    ]).finally(() => {
      pendingFishHistoryDeletions.delete(fishDeletion)
    })
    pendingFishHistoryDeletions.add(fishDeletion)
  }
  const tombstone = tombstoneHistoryTree(dir, historyRoot)
  if (!tombstone) {
    return false
  }
  scheduleHistoryTreeRemoval(tombstone, wslDistro)
  return true
}

// Never recursively remove history on the caller's critical path.
export function deleteWorktreeHistoryDir(worktreeId: string): void {
  const worktreeHash = hashWorktreeId(worktreeId)
  const historyRoot = getHistoryRoot()
  try {
    if (scheduleWorktreeHistoryTreeDeletion(join(historyRoot, worktreeHash), historyRoot)) {
      console.log(`[pty:history] Scheduled history delete for worktree ${worktreeId}`)
    }
  } catch (err) {
    console.warn(
      `[pty:history] Failed to schedule history delete: ${err instanceof Error ? err.message : String(err)}`
    )
  }

  try {
    for (const distroRoot of listWslHistoryRoots()) {
      scheduleWorktreeHistoryTreeDeletion(join(distroRoot, worktreeHash), distroRoot)
    }
  } catch (err) {
    console.warn(
      `[pty:history] Failed to schedule WSL history delete: ${err instanceof Error ? err.message : String(err)}`
    )
  }
}
