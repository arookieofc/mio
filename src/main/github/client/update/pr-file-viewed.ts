import type { GhAccountBinding } from '../../../../shared/github/accounts/account-binding'
import type { LocalGitExecOptions } from '../../repositories/github-repository-identity'
import { resolveGitHubRepoExecution } from '../../repositories/github-api-repository'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../../shared/github/repositories/repository-identity'
import { runPullRequestGraphqlUpdate } from './run-pr-graphql-update'
export async function setPRFileViewed(args: {
  repoPath: string
  connectionId?: string | null
  localGitOptions?: LocalGitExecOptions
  prRepo?: GitHubApiRepository | null
  pullRequestId: string
  path: string
  viewed: boolean
  expectedGhAccount?: GhAccountBinding | null
}): Promise<boolean> {
  const { ownerRepo, ghOptions } = await resolveGitHubRepoExecution(
    args.repoPath,
    args.prRepo,
    args.connectionId,
    args.localGitOptions,
    args.expectedGhAccount
  )
  if (!ownerRepo) {
    return false
  }
  const mutation = args.viewed ? 'markFileAsViewed' : 'unmarkFileAsViewed'
  const query = `mutation($pullRequestId: ID!, $path: String!) {
    ${mutation}(input: { pullRequestId: $pullRequestId, path: $path }) {
      pullRequest { id }
    }
  }`
  // Per-file viewed toggles can produce high GraphQL volume; respect the budget floor.
  return runPullRequestGraphqlUpdate(ownerRepo, ghOptions, mutation, query, () => [
    `pullRequestId=${args.pullRequestId}`,
    `path=${args.path}`
  ])
}
