import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { GitHubRepositoryIdentity } from '../../../../../shared/github/repositories/repository-identity'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import { getGitHubRuntimeRepoId } from './github-source-runtime-context'

type GitHubReviewerMutationArgs = {
  action: 'request' | 'remove'
  target: RuntimeClientTarget
  repoPath: string
  repoId: string
  sourceContext?: TaskSourceContext | null
  prNumber: number
  reviewers: string[]
  reviewRepo: GitHubRepositoryIdentity | null
}

export function runGitHubReviewerMutation({
  action,
  target,
  repoPath,
  repoId,
  sourceContext,
  prNumber,
  reviewers,
  reviewRepo
}: GitHubReviewerMutationArgs): Promise<{ ok: boolean; error?: string }> {
  if (target.kind === 'environment') {
    return callRuntimeRpc<{ ok: boolean; error?: string }>(
      target,
      action === 'request' ? 'github.requestPRReviewers' : 'github.removePRReviewers',
      {
        repo: getGitHubRuntimeRepoId(sourceContext, repoId),
        prNumber,
        reviewers,
        prRepo: reviewRepo
      },
      { timeoutMs: 30_000 }
    )
  }
  return window.api.gh[action === 'request' ? 'requestPRReviewers' : 'removePRReviewers']({
    repoPath,
    repoId,
    sourceContext,
    prNumber,
    reviewers,
    prRepo: reviewRepo
  })
}
