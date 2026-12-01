import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentCapabilityProof } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import {
  GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE,
  getGitHubSubmitPRReviewRuntimeCapability
} from '../../../../shared/source-control/runtime/source-control-runtime-capabilities'
import {
  getGitHubRuntimeRepoId,
  getGitHubSourceRuntimeHost
} from '@/lib/work-items/github/github-source-runtime-context'
import { notifyWorkItemDetailsMutation } from '@/components/github/github-work-item-comment-mutations'
import type {
  GitHubPRReviewDraftComment,
  GitHubPRReviewEvent
} from '../../../../shared/github/pull-requests/pull-request-types'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../shared/github/repositories/repository-identity'

export async function submitPRReviewForRepo(args: {
  repoId?: string
  repoPath: string
  sourceContext?: TaskSourceContext | null
  prNumber: number
  prRepo?: GitHubOwnerRepo | null
  event: GitHubPRReviewEvent
  body: string
  commitId?: string
  comments?: GitHubPRReviewDraftComment[]
}): Promise<Awaited<ReturnType<typeof window.api.gh.submitPRReview>>> {
  const { repoId, repoPath, sourceContext, ...review } = args
  const runtimeHost = getGitHubSourceRuntimeHost(sourceContext)
  if (runtimeHost) {
    const proof = await runtimeEnvironmentCapabilityProof(
      runtimeHost.environmentId,
      getGitHubSubmitPRReviewRuntimeCapability(review)
    )
    if (!proof.supported || !proof.runtimeId) {
      throw new Error(GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE)
    }
    const result = await callRuntimeRpc<Awaited<ReturnType<typeof window.api.gh.submitPRReview>>>(
      { kind: 'environment', environmentId: runtimeHost.environmentId },
      'github.submitPRReview',
      {
        ...review,
        repo: getGitHubRuntimeRepoId(sourceContext, repoId),
        prRepo: review.prRepo ?? null
      },
      {
        timeoutMs: 30_000,
        expectedEnvironmentPairingRevision: proof.pairingRevision,
        expectedEnvironmentRuntimeId: proof.runtimeId
      }
    )
    if (result.ok) {
      notifyWorkItemDetailsMutation(
        {
          repoPath,
          repoId,
          sourceContext,
          type: 'pr',
          number: review.prNumber
        },
        { local: false }
      )
    }
    return result
  }
  return window.api.gh.submitPRReview({
    ...review,
    repoPath,
    repoId,
    sourceContext,
    prRepo: review.prRepo ?? null
  })
}
