/** Sweep provider sessions and local registry independently of the teardown entrypoint to avoid a dependency cycle. */

import type { IPtyProvider } from '../../../providers/pty/provider-contract'
import { listRegisteredPtys } from '../../../memory/pty-registry'
import { worktreePtyOwnership } from '../../../providers/pty/worktree-ownership'
import { mapWithConcurrency } from '../../../../shared/concurrency/map-with-concurrency'
import { teardownRpcDeadline } from './worktree-teardown-deadline'

// Bound provider/RPC fanout while allowing normal shutdown requests to coalesce into one process scan.
const WORKTREE_TEARDOWN_CONCURRENCY = 32

type StopWorktreePty = (
  ptyId: string,
  stop: () => Promise<boolean>
) => Promise<{ stopped: boolean; owner: boolean }>

export async function sweepProviderByPrefix(
  worktreeId: string,
  provider: IPtyProvider,
  deadline: number,
  stopPty: StopWorktreePty,
  onPtyStopped?: (ptyId: string) => void,
  failClosed = false
): Promise<number> {
  const rpcDeadline = teardownRpcDeadline(deadline)
  const sessions = failClosed
    ? await provider.listProcesses({ deadlineMs: rpcDeadline, worktreeId })
    : await provider.listProcesses({ deadlineMs: rpcDeadline, worktreeId }).catch(() => [])
  const ownedIds = sessions.filter(worktreePtyOwnership(worktreeId)).map((session) => session.id)
  return sweepPtys(ownedIds, provider, deadline, rpcDeadline, stopPty, onPtyStopped)
}

export async function sweepRegistryForWorktree(
  worktreeId: string,
  localProvider: IPtyProvider,
  deadline: number,
  stopPty: StopWorktreePty,
  onPtyStopped?: (ptyId: string) => void
): Promise<number> {
  const rpcDeadline = teardownRpcDeadline(deadline)
  const ownedIds = listRegisteredPtys()
    .filter((entry) => entry.worktreeId === worktreeId)
    .map((entry) => entry.ptyId)
  return sweepPtys(ownedIds, localProvider, deadline, rpcDeadline, stopPty, onPtyStopped)
}

async function sweepPtys(
  ptyIds: readonly string[],
  provider: IPtyProvider,
  deadline: number,
  rpcDeadline: number,
  stopPty: StopWorktreePty,
  onPtyStopped?: (ptyId: string) => void
): Promise<number> {
  const stopped = await mapWithConcurrency(ptyIds, WORKTREE_TEARDOWN_CONCURRENCY, async (ptyId) => {
    if (Date.now() >= deadline) {
      return 0
    }
    const stopResult = await stopPty(ptyId, async () => {
      if (Date.now() >= deadline) {
        return false
      }
      try {
        await provider.shutdown(ptyId, { immediate: true, deadlineMs: rpcDeadline })
        return Date.now() < deadline
      } catch {
        return false
      }
    })
    if (stopResult.owner && Date.now() < deadline) {
      clearStoppedPtyState(ptyId, onPtyStopped)
      return 1
    }
    return 0
  })
  return stopped.reduce<number>((count, value) => count + value, 0)
}

export function clearStoppedPtyState(ptyId: string, onPtyStopped?: (ptyId: string) => void): void {
  try {
    // Daemon shutdown may omit local pty:exit; removal must still drop memory rows.
    onPtyStopped?.(ptyId)
  } catch {
    /* cleanup is best-effort and must not block git-level removal */
  }
}
