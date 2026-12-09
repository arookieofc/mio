import type { AppState } from '../../types'
import type { HostedReviewSlice } from './hosted-review'
import type { CreateHostedReviewArgs } from '../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import {
  findHostedReviewRepoByPath,
  hostedReviewRepoOwnerTarget,
  type CreateHostedReviewStoreInput
} from './hosted-review-cache-state'

export function createHostedReviewCreation(
  get: () => AppState
): Pick<HostedReviewSlice, 'createHostedReview' | 'createStackedHostedReview'> {
  const create = async <Result>(
    repoPath: string,
    input: CreateHostedReviewStoreInput,
    method: 'hostedReview.create' | 'hostedReview.createStacked',
    timeoutMs: number,
    createLocal: (args: CreateHostedReviewArgs) => Promise<Result>
  ): Promise<Result> => {
    const repo = findHostedReviewRepoByPath(
      get().repos,
      repoPath,
      input.repoId,
      input.repoOwnerExecutionHostId
    )
    const target = hostedReviewRepoOwnerTarget(repo)
    const {
      repoId: inputRepoId,
      repoOwnerExecutionHostId: _ownerHostId,
      ...hostedReviewInput
    } = input
    if (target.kind === 'environment') {
      const { worktreePath, ...runtimeInput } = hostedReviewInput
      return callRuntimeRpc<Result>(
        target,
        method,
        {
          repo: repo?.id ?? repoPath,
          ...(worktreePath ? { worktree: `path:${worktreePath}` } : {}),
          ...runtimeInput
        },
        { timeoutMs }
      )
    }
    return createLocal({
      repoPath,
      repoId: repo?.id ?? inputRepoId ?? undefined,
      connectionId: repo?.connectionId ?? null,
      ...hostedReviewInput
    })
  }

  return {
    createHostedReview: (repoPath, input) =>
      create(repoPath, input, 'hostedReview.create', 60_000, (args) =>
        window.api.hostedReview.create(args)
      ),
    createStackedHostedReview: (repoPath, input) =>
      create(repoPath, input, 'hostedReview.createStacked', 90_000, (args) =>
        window.api.hostedReview.createStacked(args)
      )
  }
}
