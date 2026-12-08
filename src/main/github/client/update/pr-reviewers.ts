import { invalidateReviewLookupsAfterPRMutation } from '../../pull-requests/refresh/pr-mutation-review-invalidation'
import { ghExecFileAsync } from '../../../git/command-runner/hosted-cli/gh-exec-file'
import { acquire, release } from '../../execution/github-operation-slots'
import type { LocalGitExecOptions } from '../../repositories/github-repository-identity'
import { resolveGitHubRepoExecution } from '../../repositories/github-api-repository'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../../shared/github/repositories/repository-identity'
import { codeHostFailure } from '../../../../shared/source-control/code-host-failure-copy'

type ReviewerUpdate = (
  repoPath: string,
  prNumber: number,
  reviewers: string[],
  connectionId?: string | null,
  prRepo?: GitHubApiRepository | null,
  localGitOptions?: LocalGitExecOptions
) => Promise<{ ok: true } | { ok: false; error: string }>

function reviewerUpdateArgs(
  repository: GitHubApiRepository,
  prNumber: number,
  logins: string[],
  operation: 'add' | 'remove'
): string[] {
  if (logins.every((login) => /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(login))) {
    return [
      'api',
      '-X',
      operation === 'add' ? 'POST' : 'DELETE',
      `repos/${repository.owner}/${repository.repo}/pulls/${prNumber}/requested_reviewers`,
      ...logins.flatMap((login) => ['--raw-field', `reviewers[]=${login}`])
    ]
  }
  return [
    'pr',
    'edit',
    String(prNumber),
    operation === 'add' ? '--add-reviewer' : '--remove-reviewer',
    logins.join(','),
    '--repo',
    `${repository.owner}/${repository.repo}`
  ]
}

async function updatePRReviewers(
  operation: 'add' | 'remove',
  ...args: Parameters<ReviewerUpdate>
): ReturnType<ReviewerUpdate> {
  const [repoPath, prNumber, reviewers, connectionId, prRepo, localGitOptions = {}] = args
  const logins = reviewers.map((reviewer) => reviewer.trim()).filter(Boolean)
  if (logins.length === 0) {
    return codeHostFailure('github.reviewerRequired')
  }
  const { ownerRepo, ghOptions } = await resolveGitHubRepoExecution(
    repoPath,
    prRepo,
    connectionId,
    localGitOptions
  )
  if (!ownerRepo) {
    return codeHostFailure('github.repoUnresolved')
  }
  await acquire()
  try {
    const args = reviewerUpdateArgs(ownerRepo, prNumber, logins, operation)
    await ghExecFileAsync(args, {
      ...ghOptions,
      env: { ...process.env, GH_PROMPT_DISABLED: '1' }
    })
    return { ok: true }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unknown error'
    return { ok: false, error: message }
  } finally {
    invalidateReviewLookupsAfterPRMutation(repoPath, connectionId)
    release()
  }
}

export const requestPRReviewers: ReviewerUpdate = (...args) => updatePRReviewers('add', ...args)

export const removePRReviewers: ReviewerUpdate = (...args) => updatePRReviewers('remove', ...args)
