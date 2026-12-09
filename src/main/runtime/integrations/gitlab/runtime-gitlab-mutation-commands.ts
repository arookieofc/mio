import type {
  GitLabIssueUpdate,
  GitLabMRInlineCommentInput,
  GitLabMRUpdate,
  GitLabProjectRef
} from '../../../../shared/gitlab/gitlab-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import { addIssueComment, createIssue } from '../../../gitlab/issues/gitlab-issue-queries'
import {
  addMRComment,
  addMRInlineComment,
  resolveMRDiscussion,
  updateMRReviewers
} from '../../../gitlab/merge-requests/merge-request-review-mutations'
import {
  closeMR,
  mergeMR,
  reopenMR
} from '../../../gitlab/merge-requests/merge-request-state-mutations'
import { getJobTrace, retryJob } from '../../../gitlab/pipelines/pipeline-job-mutations'
import { updateIssue } from '../../../gitlab/issues/issue-update'
import { updateMR } from '../../../gitlab/merge-requests/merge-request-update'
import {
  markAllTodosAsDone,
  markTodoAsDone
} from '../../../gitlab/work-items/gitlab-todo-mutations'
import { getRepoRoutingConnectionId } from '../../../../shared/execution-host/execution-host'

type LocalGitArgs = [] | [{ wslDistro?: string }]

export class RuntimeGitLabMutationCommands {
  constructor(
    private readonly deps: {
      resolveRepo: (selector: string) => Promise<Repo>
      getLocalGitArgs: (repo: Repo) => LocalGitArgs
    }
  ) {}

  private async runForRepo<T>(
    repoSelector: string,
    operation: (
      repoPath: string,
      issueSourcePreference: Repo['issueSourcePreference'],
      connectionId: ReturnType<typeof getRepoRoutingConnectionId>,
      localGitArgs: LocalGitArgs
    ) => Promise<T>
  ): Promise<T> {
    const repo = await this.deps.resolveRepo(repoSelector)
    return operation(
      repo.path,
      repo.issueSourcePreference,
      getRepoRoutingConnectionId(repo),
      this.deps.getLocalGitArgs(repo)
    )
  }

  async createGitLabRepoIssue(repoSelector: string, title: string, body: string) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      createIssue(repoPath, title, body, preference, connectionId, ...gitArgs)
    )
  }

  async updateGitLabRepoIssue(
    repoSelector: string,
    number: number,
    updates: GitLabIssueUpdate,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      updateIssue(repoPath, number, updates, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async addGitLabRepoIssueComment(
    repoSelector: string,
    number: number,
    body: string,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      addIssueComment(repoPath, number, body, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async addGitLabRepoMRComment(
    repoSelector: string,
    iid: number,
    body: string,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      addMRComment(repoPath, iid, body, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async addGitLabRepoMRInlineComment(
    repoSelector: string,
    iid: number,
    input: GitLabMRInlineCommentInput,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      addMRInlineComment(repoPath, iid, input, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async resolveGitLabRepoMRDiscussion(
    repoSelector: string,
    iid: number,
    discussionId: string,
    resolved: boolean,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      resolveMRDiscussion(
        repoPath,
        iid,
        discussionId,
        resolved,
        preference,
        connectionId,
        projectRef,
        ...gitArgs
      )
    )
  }

  async getGitLabRepoJobTrace(
    repoSelector: string,
    jobId: number,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      getJobTrace(repoPath, jobId, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async retryGitLabRepoJob(
    repoSelector: string,
    jobId: number,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      retryJob(repoPath, jobId, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async mergeGitLabRepoMR(
    repoSelector: string,
    iid: number,
    method?: 'merge' | 'squash' | 'rebase',
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      mergeMR(repoPath, iid, method ?? 'merge', preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async updateGitLabRepoMRState(
    repoSelector: string,
    iid: number,
    state: 'opened' | 'closed',
    projectRef?: GitLabProjectRef | null
  ) {
    const updateState = state === 'closed' ? closeMR : reopenMR
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      updateState(repoPath, iid, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async updateGitLabRepoMR(
    repoSelector: string,
    iid: number,
    updates: GitLabMRUpdate,
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      updateMR(repoPath, iid, updates, preference, connectionId, projectRef, ...gitArgs)
    )
  }

  async updateGitLabRepoMRReviewers(
    repoSelector: string,
    iid: number,
    reviewerIds: number[],
    projectRef?: GitLabProjectRef | null
  ) {
    return this.runForRepo(repoSelector, (repoPath, preference, connectionId, gitArgs) =>
      updateMRReviewers(
        repoPath,
        iid,
        reviewerIds,
        preference,
        connectionId,
        projectRef,
        ...gitArgs
      )
    )
  }

  async markGitLabRepoTodoAsDone(repoSelector: string, todoId: number) {
    return this.runForRepo(repoSelector, (repoPath, _preference, connectionId, gitArgs) =>
      markTodoAsDone(repoPath, todoId, connectionId, ...gitArgs)
    )
  }

  async markAllGitLabRepoTodosAsDone(repoSelector: string) {
    return this.runForRepo(repoSelector, (repoPath, _preference, connectionId, gitArgs) =>
      markAllTodosAsDone(repoPath, connectionId, ...gitArgs)
    )
  }
}
