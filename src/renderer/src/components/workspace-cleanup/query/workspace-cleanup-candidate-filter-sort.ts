import {
  isWorkspaceCleanupHeadLanded,
  type WorkspaceCleanupCandidate
} from '../../../../../shared/workspace-cleanup/workspace-cleanup'
import type { WorkspaceCleanupGitState } from '../../../../../shared/workspace-cleanup/workspace-cleanup-filter-model'

/** Unpushed outranks unknown: a lost commit is worse than an unreadable status. */
export function getWorkspaceCleanupGitState(
  candidate: WorkspaceCleanupCandidate
): WorkspaceCleanupGitState {
  if (hasUnpushedCommits(candidate)) {
    return 'unpushed'
  }
  if (isGitStatusUnknown(candidate)) {
    return 'unknown'
  }
  if (candidate.git.clean === true) {
    return 'clean'
  }
  return candidate.git.clean === false ? 'dirty' : 'unknown'
}

function hasUnpushedCommits(candidate: WorkspaceCleanupCandidate): boolean {
  // Commits ahead of an upstream can already be in the base after a squash.
  if (isWorkspaceCleanupHeadLanded(candidate.git.merge)) {
    return false
  }
  return (candidate.git.upstreamAhead ?? 0) > 0 || candidate.blockers.includes('unpushed-commits')
}

function isGitStatusUnknown(candidate: WorkspaceCleanupCandidate): boolean {
  return (
    candidate.git.clean === null ||
    candidate.blockers.includes('git-status-error') ||
    candidate.blockers.includes('unknown-base')
  )
}
