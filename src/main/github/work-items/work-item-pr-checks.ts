import { getPRChecksObservation } from '../client/check/get-pr-checks'
import type { PRChecksObservation } from '../client/check/pr-checks-last-outcome'
import type { LocalGitExecOptions } from '../repositories/github-repository-identity'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../shared/github/repositories/repository-identity'

function localGitOptionArgs(options: LocalGitExecOptions = {}): [] | [LocalGitExecOptions] {
  return Object.keys(options).length > 0 ? [options] : []
}

export async function getPRChecksForDetails(
  repoPath: string,
  prNumber: number,
  headSha: string | undefined,
  repository: GitHubApiRepository | null,
  canonical: boolean,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<PRChecksObservation> {
  if (!repository) {
    return { checks: [] }
  }
  try {
    return await getPRChecksObservation(
      repoPath,
      prNumber,
      headSha,
      repository,
      { noCache: true, userRefresh: canonical },
      connectionId,
      ...localGitOptionArgs(localGitOptions)
    )
  } catch (error) {
    console.warn('getWorkItemDetails PR checks failed:', error)
    return { checks: [] }
  }
}
