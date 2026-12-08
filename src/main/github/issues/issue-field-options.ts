import type { GhAccountBinding } from '../../../shared/github/accounts/account-binding'
import type { GitHubAssignableUser } from '../../../shared/github/pull-requests/pull-request-types'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../shared/github/repositories/repository-identity'
import type { IssueSourcePreference } from '../../../shared/repository/repo-types'
import type { LocalGitExecOptions } from '../repositories/github-repository-identity'
import { resolveIssueGitHubRepoExecution } from '../repositories/github-api-repository'
import { withGitHubOperationSlot } from '../execution/github-operation-slots'
import { ghExecFileAsync } from '../../git/command-runner/hosted-cli/gh-exec-file'

async function readIssueFieldOptions<Item>(
  endpoint: string,
  query: string,
  parse: (stdout: string) => Item[],
  ...execution: Parameters<typeof resolveIssueGitHubRepoExecution>
): Promise<Item[]> {
  const { ownerRepo, ghOptions } = await resolveIssueGitHubRepoExecution(...execution)
  if (!ownerRepo) {
    return []
  }
  return withGitHubOperationSlot(
    async () => {
      const { stdout } = await ghExecFileAsync(
        [
          'api',
          '--paginate',
          `repos/${ownerRepo.owner}/${ownerRepo.repo}/${endpoint}`,
          '--jq',
          query
        ],
        ghOptions
      )
      return parse(stdout)
    },
    () => []
  )
}

export function listLabels(
  repoPath: string,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {},
  repositoryOverride?: GitHubOwnerRepo | null,
  expectedGhAccount?: GhAccountBinding | null
): Promise<string[]> {
  return readIssueFieldOptions(
    'labels',
    '.[].name',
    (stdout) =>
      stdout
        .trim()
        .split('\n')
        .filter((label) => label.length > 0),
    repoPath,
    preference,
    connectionId,
    localGitOptions,
    repositoryOverride,
    expectedGhAccount
  )
}

export function listAssignableUsers(
  repoPath: string,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {},
  repositoryOverride?: GitHubOwnerRepo | null,
  expectedGhAccount?: GhAccountBinding | null
): Promise<GitHubAssignableUser[]> {
  // REST pagination covers all assignees; jq emits NDJSON instead of concatenated page arrays.
  return readIssueFieldOptions(
    'assignees?per_page=100',
    '.[] | {login, avatar_url}',
    parseAssignableUsers,
    repoPath,
    preference,
    connectionId,
    localGitOptions,
    repositoryOverride,
    expectedGhAccount
  )
}

function parseAssignableUsers(stdout: string): GitHubAssignableUser[] {
  type RESTAssignee = { login?: string; avatar_url?: string | null }
  const users: GitHubAssignableUser[] = []
  for (const line of stdout.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) {
      continue
    }
    try {
      const user = JSON.parse(trimmed) as RESTAssignee
      if (user.login) {
        users.push({
          login: user.login,
          name: null,
          avatarUrl: user.avatar_url ?? ''
        })
      }
    } catch {
      // Skip malformed NDJSON lines defensively.
    }
  }
  return users
}
