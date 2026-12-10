import path from 'node:path'
import '../../shared/worktree/id'
import '../../shared/repository/repo-kind'
import type {
  WorkspacePortKillRequest,
  WorkspacePortKillResult,
  WorkspacePortProbe,
  WorkspacePortScanResult
} from '../../shared/workspace/ports/workspace-ports'
import { scanWorkspacePorts } from './local-workspace-port-scanner'
import type { WorkspacePortScanOptions } from './local-workspace-port-scan-state'

export type WorkspacePortProbeInput = WorkspacePortProbe & {
  /** True only when this host itself runs the workspace. */
  runsHere: boolean
}

export function filterWorkspacePortProbes(
  worktrees: readonly WorkspacePortProbeInput[],
  repoId?: string
): WorkspacePortProbe[] {
  return worktrees.flatMap((worktree) => {
    if ((repoId && worktree.repoId !== repoId) || !worktree.runsHere) {
      return []
    }
    return [
      {
        id: worktree.id,
        repoId: worktree.repoId,
        displayName: worktree.displayName || path.basename(worktree.path),
        path: worktree.path
      }
    ]
  })
}

export async function killWorkspacePort(
  worktrees: readonly WorkspacePortProbe[],
  args: WorkspacePortKillRequest
): Promise<WorkspacePortKillResult> {
  if (!Number.isSafeInteger(args.pid) || args.pid <= 0 || !Number.isSafeInteger(args.port)) {
    return { ok: false, reason: 'Invalid process or port.' }
  }

  // Stop authorization needs fresh owner metadata, even during background skip cycles (#11161).
  const scan = await scanWorkspacePorts([...worktrees], undefined, { requireMetadata: true })
  const port = scan.ports.find(
    (candidate) => candidate.pid === args.pid && candidate.port === args.port
  )

  if (!port) {
    return { ok: false, reason: 'The port is no longer listening.' }
  }
  if (port.kind !== 'workspace') {
    return { ok: false, reason: 'Only workspace-owned local processes can be stopped here.' }
  }
  const pid = port.pid
  if (!pid) {
    return { ok: false, reason: 'The owning process is unknown.' }
  }
  if (pid === process.pid) {
    return { ok: false, reason: 'Mio cannot stop its own process.' }
  }

  try {
    process.kill(pid, 'SIGTERM')
    return { ok: true }
  } catch (error) {
    // ESRCH after authorization means the listener already exited; Stop succeeded.
    if ((error as NodeJS.ErrnoException)?.code === 'ESRCH') {
      return { ok: true }
    }
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, reason: message || 'Failed to stop the process.' }
  }
}

export async function scanWorkspacePortProbes(
  worktrees: readonly WorkspacePortProbe[],
  options?: WorkspacePortScanOptions
): Promise<WorkspacePortScanResult> {
  return scanWorkspacePorts([...worktrees], undefined, options)
}
