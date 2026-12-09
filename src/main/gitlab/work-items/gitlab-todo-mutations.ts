import type { GitLabTodoMutationResult } from '../../../shared/gitlab/gitlab-types'
import {
  classifiedFailure,
  codeHostFailure
} from '../../../shared/source-control/code-host-failure-copy'
import { glabExecFileAsync } from '../../git/command-runner/hosted-cli/glab-exec-file'
import { getGlabKnownHosts, type LocalGitExecOptions } from '../projects/gitlab-known-host-probe'
import {
  getProjectRef,
  glabHostnameArgs,
  glabRepoExecOptions
} from '../projects/gitlab-project-ref-resolution'
import { classifyGlabError } from '../requests/glab-error-classification'
import { normalizeGitLabTodoId } from '../requests/gitlab-preload-args'
import { withGlabRequestSlot } from '../requests/glab-request-admission'

async function runTodoMutation(
  repoPath: string,
  endpoint: string,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<GitLabTodoMutationResult> {
  const knownHosts = await getGlabKnownHosts(connectionId, localGitOptions)
  const projectRef = await getProjectRef(repoPath, knownHosts, connectionId, localGitOptions)
  if (connectionId && !projectRef) {
    return codeHostFailure('gitlab.projectUnresolved')
  }
  return withGlabRequestSlot<GitLabTodoMutationResult, GitLabTodoMutationResult>(
    async () => {
      await glabExecFileAsync(
        [
          'api',
          ...(projectRef ? glabHostnameArgs(projectRef, connectionId) : []),
          '-X',
          'POST',
          endpoint
        ],
        {
          ...glabRepoExecOptions(repoPath, connectionId, localGitOptions),
          idempotent: false
        }
      )
      return { ok: true }
    },
    (err) => {
      const msg = err instanceof Error ? err.message : String(err)
      return classifiedFailure(classifyGlabError(msg))
    }
  )
}

/** Mark a single GitLab to-do as done (`POST /todos/:id/mark_as_done`). */
export async function markTodoAsDone(
  repoPath: string,
  todoId: number,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<GitLabTodoMutationResult> {
  const validId = normalizeGitLabTodoId(todoId)
  if (validId === null) {
    return codeHostFailure('invalidRequest', 'Invalid GitLab to-do ID.')
  }
  return runTodoMutation(repoPath, `todos/${validId}/mark_as_done`, connectionId, localGitOptions)
}

/** Mark all pending GitLab to-dos for the authenticated user as done (`POST /todos/mark_as_done`). */
export async function markAllTodosAsDone(
  repoPath: string,
  connectionId?: string | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<GitLabTodoMutationResult> {
  return runTodoMutation(repoPath, 'todos/mark_as_done', connectionId, localGitOptions)
}
