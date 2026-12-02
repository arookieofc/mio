import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { runtimeEnvironmentCapabilityProof } from '@/runtime/rpc/compatibility/runtime-capability-proof'
import { mapRepoPathArg } from '@/runtime/source-control/forge/runtime-repo-selector-params'
import type { GithubPullRequestApi } from '../../../../../shared/desktop-api/api/github/github-pull-request-api'
import {
  GITHUB_SUBMIT_PR_REVIEW_BATCH_RUNTIME_CAPABILITY,
  GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE,
  getGitHubSubmitPRReviewRuntimeCapability
} from '../../../../../shared/source-control/runtime/source-control-runtime-capabilities'
import { callRuntimeResult, getRemoteRuntimeStatus } from '../../runtime/client/web-runtime-calls'
import { requireActiveEnvironment } from '../../runtime/client/web-runtime-session'
import { GITHUB_WEB_RPC_METHODS } from './web-github-routes'

type ReviewResult = Awaited<ReturnType<GithubPullRequestApi['submitPRReview']>>

export const submitWebGitHubPRReview: GithubPullRequestApi['submitPRReview'] = async (args) => {
  const capability = getGitHubSubmitPRReviewRuntimeCapability(args)
  const params = mapRepoPathArg(args)
  if (capability === GITHUB_SUBMIT_PR_REVIEW_BATCH_RUNTIME_CAPABILITY) {
    const environmentId = requireActiveEnvironment().id
    const proof = await runtimeEnvironmentCapabilityProof(environmentId, capability).catch(
      () => null
    )
    if (!proof?.supported || !proof.runtimeId) {
      return { ok: false, error: GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE }
    }
    return callRuntimeRpc<ReviewResult>(
      { kind: 'environment', environmentId },
      GITHUB_WEB_RPC_METHODS.submitPRReview,
      params,
      {
        timeoutMs: 30_000,
        expectedEnvironmentPairingRevision: proof.pairingRevision,
        expectedEnvironmentRuntimeId: proof.runtimeId
      }
    )
  }
  const status = await getRemoteRuntimeStatus().catch(() => null)
  if (!status?.capabilities?.includes(capability)) {
    return { ok: false, error: GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE }
  }
  return callRuntimeResult<ReviewResult>(GITHUB_WEB_RPC_METHODS.submitPRReview, params)
}
