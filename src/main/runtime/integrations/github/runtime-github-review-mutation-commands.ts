import type { GhAccountBinding } from '../../../../shared/github/accounts/account-binding'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../shared/github/repositories/repository-identity'
import type { GitHubPullRequestStateUpdate } from '../../../../shared/work-items/issue-mutation-types'
import type { GitHubReactionContent } from '../../../../shared/github/comments/comment-types'
import type {
  GitHubPRReviewDraftComment,
  GitHubPRReviewEvent
} from '../../../../shared/github/pull-requests/pull-request-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { LocalProjectGhExecOptions } from '../../../workspaces/execution-host/project-runtime-git-options'
import { mergePR } from '../../../github/client/merge/merge-pr'
import { markPRDraft, markPRReadyForReview } from '../../../github/client/update/pr-ready'
import { removePRReviewers, requestPRReviewers } from '../../../github/client/update/pr-reviewers'
import { rerunPRChecks } from '../../../github/client/check/rerun-pr-checks'
import { resolveReviewThread } from '../../../github/client/update/resolve-review-thread'
import { setPRAutoMerge } from '../../../github/client/merge/pr-auto-merge'
import { setPRCommentReaction } from '../../../github/client/update/pr-comment-reaction'
import { setPRFileViewed } from '../../../github/client/update/pr-file-viewed'
import { submitPRReview } from '../../../github/client/create/submit-pr-review'
import { updatePRDetails, updatePRTitle } from '../../../github/client/update/pr-details'
import { updatePRState } from '../../../github/client/update/pr-state'
import { getRepoRoutingConnectionId } from '../../../../shared/execution-host/execution-host'

type LocalGitArgs = [] | [LocalProjectGhExecOptions]

type RuntimeGitHubReviewMutationCommandsDeps = {
  resolveRepo: (selector: string) => Promise<Repo>
  getLocalGitArgs: (repo: Repo) => LocalGitArgs
}

export class RuntimeGitHubReviewMutationCommands {
  constructor(private readonly deps: RuntimeGitHubReviewMutationCommandsDeps) {}

  private async runForRepo<T>(
    repoSelector: string,
    operation: (
      repoPath: string,
      connectionId: ReturnType<typeof getRepoRoutingConnectionId>,
      localGitArgs: LocalGitArgs
    ) => Promise<T>
  ): Promise<T> {
    const repo = await this.deps.resolveRepo(repoSelector)
    return operation(repo.path, getRepoRoutingConnectionId(repo), this.deps.getLocalGitArgs(repo))
  }

  async rerunRepoPRChecks(
    repoSelector: string,
    prNumber: number,
    options?: { headSha?: string; failedOnly?: boolean; prRepo?: GitHubOwnerRepo | null }
  ): Promise<Awaited<ReturnType<typeof rerunPRChecks>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      rerunPRChecks(repoPath, prNumber, options, connectionId, ...localGitArgs)
    )
  }

  async setRepoPRCommentReaction(
    repoSelector: string,
    reactionSubjectId: string,
    content: GitHubReactionContent,
    reacted: boolean,
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof setPRCommentReaction>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      setPRCommentReaction(
        repoPath,
        reactionSubjectId,
        content,
        reacted,
        connectionId,
        prRepo ?? null,
        ...localGitArgs
      )
    )
  }

  async resolveRepoReviewThread(
    repoSelector: string,
    threadId: string,
    resolve: boolean,
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof resolveReviewThread>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      resolveReviewThread(
        repoPath,
        threadId,
        resolve,
        connectionId,
        prRepo ?? null,
        ...localGitArgs
      )
    )
  }

  async setRepoPRFileViewed(
    repoSelector: string,
    args: {
      prRepo?: GitHubOwnerRepo | null
      pullRequestId: string
      path: string
      viewed: boolean
      expectedGhAccount?: GhAccountBinding | null
    }
  ): Promise<Awaited<ReturnType<typeof setPRFileViewed>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      setPRFileViewed({ repoPath, connectionId, localGitOptions: localGitArgs[0], ...args })
    )
  }

  async updateRepoPRTitle(
    repoSelector: string,
    prNumber: number,
    title: string,
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof updatePRTitle>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      updatePRTitle(repoPath, prNumber, title, connectionId, prRepo ?? null, ...localGitArgs)
    )
  }

  async updateRepoPRDetails(
    repoSelector: string,
    prNumber: number,
    updates: { title?: string; body?: string },
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof updatePRDetails>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      updatePRDetails(repoPath, prNumber, updates, connectionId, prRepo ?? null, ...localGitArgs)
    )
  }

  async mergeRepoPR(
    repoSelector: string,
    prNumber: number,
    method?: 'merge' | 'squash' | 'rebase',
    prRepo?: GitHubOwnerRepo | null,
    expectedHeadSha?: string | null
  ): Promise<Awaited<ReturnType<typeof mergePR>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      mergePR(
        repoPath,
        prNumber,
        method,
        connectionId,
        prRepo ?? null,
        expectedHeadSha ?? null,
        ...localGitArgs
      )
    )
  }

  async setRepoPRAutoMerge(
    repoSelector: string,
    prNumber: number,
    enabled: boolean,
    method?: 'merge' | 'squash' | 'rebase',
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof setPRAutoMerge>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      setPRAutoMerge(
        repoPath,
        prNumber,
        enabled,
        method,
        connectionId,
        prRepo ?? null,
        ...localGitArgs
      )
    )
  }

  async markRepoPRReadyForReview(
    repoSelector: string,
    prNumber: number,
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof markPRReadyForReview>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      markPRReadyForReview(repoPath, prNumber, connectionId, prRepo ?? null, ...localGitArgs)
    )
  }

  async markRepoPRDraft(
    repoSelector: string,
    prNumber: number,
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof markPRDraft>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      markPRDraft(repoPath, prNumber, connectionId, prRepo ?? null, ...localGitArgs)
    )
  }

  async submitRepoPRReview(
    repoSelector: string,
    prNumber: number,
    event: GitHubPRReviewEvent,
    body: string,
    prRepo?: GitHubOwnerRepo | null,
    review?: { commitId?: string; comments?: GitHubPRReviewDraftComment[] }
  ): Promise<Awaited<ReturnType<typeof submitPRReview>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      submitPRReview(
        repoPath,
        prNumber,
        event,
        body,
        connectionId,
        prRepo ?? null,
        localGitArgs[0],
        review
      )
    )
  }

  async updateRepoPRState(
    repoSelector: string,
    prNumber: number,
    updates: GitHubPullRequestStateUpdate,
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof updatePRState>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      updatePRState(repoPath, prNumber, updates, connectionId, prRepo ?? null, ...localGitArgs)
    )
  }

  async requestRepoPRReviewers(
    repoSelector: string,
    prNumber: number,
    reviewers: string[],
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof requestPRReviewers>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      requestPRReviewers(
        repoPath,
        prNumber,
        reviewers,
        connectionId,
        prRepo ?? null,
        ...localGitArgs
      )
    )
  }

  async removeRepoPRReviewers(
    repoSelector: string,
    prNumber: number,
    reviewers: string[],
    prRepo?: GitHubOwnerRepo | null
  ): Promise<Awaited<ReturnType<typeof removePRReviewers>>> {
    return this.runForRepo(repoSelector, (repoPath, connectionId, localGitArgs) =>
      removePRReviewers(
        repoPath,
        prNumber,
        reviewers,
        connectionId,
        prRepo ?? null,
        ...localGitArgs
      )
    )
  }
}
