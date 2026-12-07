import type { WorkspaceCleanupCandidate } from '../../../../../shared/workspace-cleanup/workspace-cleanup'
import { resolveWorkspaceCleanupRemovalHostId } from '../../../../../shared/workspace-cleanup/workspace-cleanup-host-identity'
import { runWorktreeDelete } from '@/components/sidebar/workspace-actions/deletion/delete-worktree-flow'

export function openWorkspaceCleanupForgetLocally(candidate: WorkspaceCleanupCandidate): void {
  runWorktreeDelete(candidate.worktreeId, {
    expectedHostId: resolveWorkspaceCleanupRemovalHostId(candidate) ?? undefined
  })
}
