import { githubBodyMediaHeaders } from '../../attachments/body-image-urls'
import { invalidateReviewLookupsAfterPRMutation } from '../../pull-requests/refresh/pr-mutation-review-invalidation'
import { ghExecFileAsync } from '../../../git/command-runner/hosted-cli/gh-exec-file'
import { acquire, release } from '../../execution/github-operation-slots'
import { classifyPullRequestUpdateError } from '../../api/gh-error-classification'
import type { LocalGitExecOptions } from '../../repositories/github-repository-identity'
import { resolveGitHubRepoExecution } from '../../repositories/github-api-repository'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../../shared/github/repositories/repository-identity'
import type { GitHubPRReviewEvent } from '../../../../shared/github/pull-requests/pull-request-types'
import {
  codeHostFailure,
  classifiedFailure
} from '../../../../shared/source-control/code-host-failure-copy'

export async function submitPRReview(
  repoPath: string,
  prNumber: number,
  event: GitHubPRReviewEvent,
  body: string,
  connectionId?: string | null,
  prRepo?: GitHubApiRepository | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { ownerRepo, ghOptions } = await resolveGitHubRepoExecution(
    repoPath,
    prRepo,
    connectionId,
    localGitOptions
  )
  if (!ownerRepo) {
    return codeHostFailure('github.repoUnresolved')
  }
  const trimmedBody = body.trim()
  await acquire()
  try {
    await ghExecFileAsync(
      [
        'api',
        ...githubBodyMediaHeaders(trimmedBody),
        '-X',
        'POST',
        `repos/${ownerRepo.owner}/${ownerRepo.repo}/pulls/${prNumber}/reviews`,
        '--raw-field',
        `event=${event}`,
        ...(trimmedBody ? ['--raw-field', `body=${trimmedBody}`] : [])
      ],
      ghOptions
    )
    return { ok: true }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : typeof err === 'string' ? err : 'Unknown error'
    return classifiedFailure(classifyPullRequestUpdateError(message))
  } finally {
    invalidateReviewLookupsAfterPRMutation(repoPath, connectionId)
    release()
  }
}
