import type { GithubPullRequestApi } from '../../../../shared/desktop-api/api/github/github-pull-request-api'
import type {
  GitHubCommentResult,
  GitHubPRReviewCommentInput
} from '../../../../shared/github/comments/comment-types'
import {
  GITHUB_ADD_PR_REVIEW_COMMENT_SIDE_RUNTIME_CAPABILITY,
  GITHUB_ADD_PR_REVIEW_COMMENT_SIDE_UPDATE_REQUIRED_MESSAGE
} from '../../../../shared/source-control/runtime/source-control-runtime-capabilities'
import { GITHUB_WEB_RPC_METHODS } from '@/web/preload-api/github/web-github-routes'
import { callRuntimeResult } from '@/web/runtime/client/web-runtime-calls'
import { requireActiveEnvironment } from '@/web/runtime/client/web-runtime-session'
import { callRuntimeRpc } from '../rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentCapabilityProof } from '../rpc/compatibility/runtime-capability-proof'
import { mapRepoPathArg } from '../source-control/forge/runtime-repo-selector-params'

type AddPRReviewComment = GithubPullRequestApi['addPRReviewComment']
type RuntimeReviewCommentArgs = Omit<GitHubPRReviewCommentInput, 'repoPath'> & {
  repo: string | undefined
}

export async function addRuntimePRReviewComment(
  environmentId: string,
  args: RuntimeReviewCommentArgs | Parameters<AddPRReviewComment>[0]
): Promise<GitHubCommentResult> {
  const proof =
    args.side === 'LEFT'
      ? await runtimeEnvironmentCapabilityProof(
          environmentId,
          GITHUB_ADD_PR_REVIEW_COMMENT_SIDE_RUNTIME_CAPABILITY
        )
      : undefined
  if (proof && (!proof.supported || !proof.runtimeId)) {
    return { ok: false, error: GITHUB_ADD_PR_REVIEW_COMMENT_SIDE_UPDATE_REQUIRED_MESSAGE }
  }
  return callRuntimeRpc<GitHubCommentResult>(
    { kind: 'environment', environmentId },
    GITHUB_WEB_RPC_METHODS.addPRReviewComment,
    mapRepoPathArg(args),
    {
      timeoutMs: 30_000,
      expectedEnvironmentPairingRevision: proof?.pairingRevision,
      expectedEnvironmentRuntimeId: proof?.runtimeId
    }
  )
}

export const addWebPRReviewComment: AddPRReviewComment = async (args) =>
  args.side === 'LEFT'
    ? addRuntimePRReviewComment(requireActiveEnvironment().id, args)
    : callRuntimeResult(GITHUB_WEB_RPC_METHODS.addPRReviewComment, mapRepoPathArg(args))
