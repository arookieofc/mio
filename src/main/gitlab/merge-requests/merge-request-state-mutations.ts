import type { IssueSourcePreference } from '../../../shared/repository/repo-types'
import { acquire, release } from '../requests/glab-request-admission'
import { glabHostEnvOptions, glabRepoExecOptions } from '../projects/gitlab-project-ref-resolution'
import { glabExecFileAsync } from '../../git/command-runner/hosted-cli/glab-exec-file'
import type { LocalGitExecOptions } from '../projects/gitlab-known-host-probe'
import type { ProjectRef } from '../projects/project-ref-parser'
import { withProjectRef } from './merge-request-project-resolution'
import { codeHostFailure } from '../../../shared/source-control/code-host-failure-copy'
import { invalidateReviewLookupsAfterPRMutation } from '../../github/pull-requests/refresh/pr-mutation-review-invalidation'

// Why: glab's MRCheckErrors refuses a no-op close/reopen with these fixed texts; every other
// failure, including "has already been merged", must surface.
const GLAB_MR_ALREADY_CLOSED = 'this merge request has been closed'
const GLAB_MR_ALREADY_OPEN = 'this merge request is already open'

type MergeRequestMutationResult = { ok: true } | { ok: false; error: string }

async function mutateMR(
  repoPath: string,
  buildArgs: (repoFlag: string) => string[],
  options: {
    preference?: IssueSourcePreference
    connectionId?: string | null
    projectRef?: ProjectRef | null
    localGitOptions?: LocalGitExecOptions
    alreadyAppliedMessage?: string
  }
): Promise<MergeRequestMutationResult> {
  const {
    preference,
    connectionId,
    projectRef,
    localGitOptions = {},
    alreadyAppliedMessage
  } = options
  return withProjectRef<MergeRequestMutationResult>(
    repoPath,
    preference,
    connectionId,
    projectRef,
    async (projectRef, repoFlag) => {
      await acquire()
      try {
        await glabExecFileAsync(buildArgs(repoFlag), {
          ...glabRepoExecOptions(repoPath, connectionId, localGitOptions),
          ...glabHostEnvOptions(projectRef)
        })
        return { ok: true }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        if (alreadyAppliedMessage && msg.toLowerCase().includes(alreadyAppliedMessage)) {
          return { ok: true }
        }
        return { ok: false, error: msg }
      } finally {
        release()
        // Even a failed write may have landed; later reads must not reuse an answer from before it.
        invalidateReviewLookupsAfterPRMutation(repoPath, connectionId)
      }
    },
    codeHostFailure('gitlab.projectUnresolved'),
    localGitOptions
  )
}

export function closeMR(
  repoPath: string,
  iid: number,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<MergeRequestMutationResult> {
  return mutateMR(repoPath, (repoFlag) => ['mr', 'close', String(iid), '-R', repoFlag], {
    preference,
    connectionId,
    projectRef,
    localGitOptions,
    alreadyAppliedMessage: GLAB_MR_ALREADY_CLOSED
  })
}

export function reopenMR(
  repoPath: string,
  iid: number,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<MergeRequestMutationResult> {
  return mutateMR(repoPath, (repoFlag) => ['mr', 'reopen', String(iid), '-R', repoFlag], {
    preference,
    connectionId,
    projectRef,
    localGitOptions,
    alreadyAppliedMessage: GLAB_MR_ALREADY_OPEN
  })
}

export function mergeMR(
  repoPath: string,
  iid: number,
  method: 'merge' | 'squash' | 'rebase' = 'merge',
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<MergeRequestMutationResult> {
  return mutateMR(
    repoPath,
    (repoFlag) => {
      const methodFlag =
        method === 'squash' ? ['--squash'] : method === 'rebase' ? ['--rebase'] : []
      return ['mr', 'merge', String(iid), '-R', repoFlag, '--yes', ...methodFlag]
    },
    { preference, connectionId, projectRef, localGitOptions }
  )
}
