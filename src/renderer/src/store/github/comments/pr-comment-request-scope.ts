import type { AppState } from '../../types'
import type { GitHubSlice } from '../github-slice-contract'
import { hostedReviewOwnerIpcArgs } from '../../slices/hosted-review/hosted-review-cache-state'
import { callRuntimeRpc } from '../../../runtime/rpc/calls/runtime-rpc-call'
import { prCommentsCacheSuffix, sourceScopedRepoCacheKey } from '../cache/cache-identity'
import { findRepoForGitHubOwner } from '../repositories/repository-routing'
import {
  getGitHubRepoSourceSettings,
  getGitHubSourceTarget,
  getGitHubWorkItemRequestContext
} from '../work-items/work-item-routing'

type PRCommentOptions = NonNullable<Parameters<GitHubSlice['readPRComments']>[2]>
type PRCommentLocalScope = ReturnType<typeof hostedReviewOwnerIpcArgs> & {
  repoPath: string
  repoId: string | undefined
  prRepo: NonNullable<PRCommentOptions['prRepo']> | null
  sourceContext: PRCommentOptions['sourceContext']
}

type PRCommentMethod =
  | 'github.prComments'
  | 'github.addIssueComment'
  | 'github.addPRReviewCommentReply'
  | 'github.setPRCommentReaction'
  | 'github.resolveReviewThread'

export function getPRCommentRequestScope(
  get: () => AppState,
  repoPath: string,
  prNumber: number,
  options?: PRCommentOptions
) {
  const repo = findRepoForGitHubOwner(
    get(),
    options?.repoId,
    repoPath,
    options?.repoOwnerExecutionHostId
  )
  const repoId = options?.repoId ?? repo?.id
  const requestSettings = getGitHubRepoSourceSettings(get(), repo, options?.sourceContext)
  const cacheKey = sourceScopedRepoCacheKey(
    repoPath,
    repoId,
    prCommentsCacheSuffix(prNumber, options?.prRepo),
    requestSettings,
    repo?.connectionId,
    repo?.executionHostId,
    options?.sourceContext,
    repo !== undefined
  )

  return {
    cacheKey,
    // Resolve the target when the request starts, after any optimistic cache update.
    request<Result, const Params extends object>(
      method: PRCommentMethod,
      params: Params,
      local: (args: Params & PRCommentLocalScope) => Promise<Result>
    ): Promise<Result> {
      const { target } = getGitHubWorkItemRequestContext(
        get(),
        getGitHubSourceTarget(get(), repo, options?.sourceContext),
        repoId ?? repoPath,
        repoPath,
        options?.sourceContext
      )
      const prRepo = options?.prRepo ?? null
      return target.kind === 'environment'
        ? callRuntimeRpc<Result>(
            { kind: 'environment', environmentId: target.environmentId },
            method,
            { repo: target.runtimeRepoId, ...params, prRepo },
            { timeoutMs: 30_000 }
          )
        : local({
            ...params,
            repoPath,
            repoId,
            prRepo,
            ...hostedReviewOwnerIpcArgs(options),
            sourceContext: options?.sourceContext
          })
    }
  }
}
