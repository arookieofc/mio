import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { assertRuntimeEnvironmentCapability } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import {
  GITHUB_SUBMIT_PR_REVIEW_RUNTIME_CAPABILITY,
  GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE
} from '../../../../shared/source-control/runtime/source-control-runtime-capabilities'
import {
  getGitHubRuntimeRepoId,
  getGitHubSourceRuntimeHost
} from '@/lib/work-items/github/github-source-runtime-context'
import { notifyWorkItemDetailsMutation } from '@/components/github/github-work-item-comment-mutations'
import type { GitHubPRReviewEvent } from '../../../../shared/github/pull-requests/pull-request-types'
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
}): Promise<Awaited<ReturnType<typeof window.api.gh.submitPRReview>>> {
  const runtimeHost = getGitHubSourceRuntimeHost(args.sourceContext)
  if (runtimeHost) {
    await assertRuntimeEnvironmentCapability(
      runtimeHost.environmentId,
      GITHUB_SUBMIT_PR_REVIEW_RUNTIME_CAPABILITY,
      GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE
    )
    const result = await callRuntimeRpc<Awaited<ReturnType<typeof window.api.gh.submitPRReview>>>(
      { kind: 'environment', environmentId: runtimeHost.environmentId },
      'github.submitPRReview',
      {
        repo: getGitHubRuntimeRepoId(args.sourceContext, args.repoId),
        prNumber: args.prNumber,
        prRepo: args.prRepo ?? null,
        event: args.event,
        body: args.body
      },
      { timeoutMs: 30_000 }
    )
    if (result.ok) {
      notifyWorkItemDetailsMutation(
        {
          repoPath: args.repoPath,
          repoId: args.repoId,
          sourceContext: args.sourceContext,
          type: 'pr',
          number: args.prNumber
        },
        { local: false }
      )
    }
    return result
  }
  return window.api.gh.submitPRReview({
    repoPath: args.repoPath,
    repoId: args.repoId,
    sourceContext: args.sourceContext,
    prNumber: args.prNumber,
    prRepo: args.prRepo ?? null,
    event: args.event,
    body: args.body
  })
}
