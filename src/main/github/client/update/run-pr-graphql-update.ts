import type { GitHubRepositoryIdentity } from '../../../../shared/github/repositories/repository-identity'
import { ghExecFileAsync } from '../../../git/command-runner/hosted-cli/gh-exec-file'
import type { GitHubRepoExecOptions } from '../../repositories/github-api-repository'
import { withGitHubOperationSlot } from '../../execution/github-operation-slots'
import { noteRepositoryRateLimitSpend, repositoryRateLimitGuard } from '../../api/rate-limit'

export async function runPullRequestGraphqlUpdate(
  ownerRepo: GitHubRepositoryIdentity,
  ghOptions: GitHubRepoExecOptions,
  mutation: string,
  query: string,
  variables: () => string[]
): Promise<boolean> {
  const guard = repositoryRateLimitGuard(ownerRepo, 'graphql', ghOptions)
  if (guard.blocked) {
    console.warn(
      `${mutation} skipped: GitHub GraphQL rate limit nearly exhausted (${guard.remaining}/${guard.limit})`
    )
    return false
  }
  return withGitHubOperationSlot(
    async () => {
      noteRepositoryRateLimitSpend(ownerRepo, 'graphql', 1, ghOptions)
      await ghExecFileAsync(
        [
          'api',
          'graphql',
          '-f',
          `query=${query}`,
          ...variables().flatMap((variable) => ['-f', variable])
        ],
        ghOptions
      )
      return true
    },
    (err) => {
      console.warn(`${mutation} failed:`, err)
      return false
    }
  )
}
