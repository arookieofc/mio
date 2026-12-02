import { getIssueTimelineItems } from '../issues/issue-timeline'
import type { GitHubIssueTimelineItem } from '../../../shared/github/comments/comment-types'
import {
  ghRepoExecOptions,
  githubRepoContext,
  type LocalGitExecOptions
} from '../repositories/github-repository-identity'
import { githubHostExecOptions } from '../repositories/github-repository-host'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../shared/github/repositories/repository-identity'

/** The REST issues timeline endpoint covers PR events too (reviews, merges, pushes). */
export async function getPRTimelineItems(
  repoPath: string,
  prNumber: number,
  repository: GitHubApiRepository | null,
  connectionId: string | null | undefined,
  localGitOptions: LocalGitExecOptions,
  fresh: boolean
): Promise<GitHubIssueTimelineItem[]> {
  if (!repository) {
    return []
  }
  try {
    return await getIssueTimelineItems(
      repository,
      prNumber,
      {
        ...ghRepoExecOptions(githubRepoContext(repoPath, connectionId, localGitOptions)),
        ...githubHostExecOptions(repository)
      },
      fresh
    )
  } catch (error) {
    // Timeline rows are auxiliary to files/comments/checks; never let them fail the whole details read.
    console.warn('getPRTimelineItems failed:', error)
    return []
  }
}
