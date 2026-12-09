import type { GitHubNotificationError } from '../../../shared/github/notifications/notification-types'
import { githubProjectHost } from '../../../shared/github/projects/project-identity'
import { ghAuthLoginCommand } from '../../../shared/github/projects/project-gh-auth-commands'
import { isDefaultGitHubHost } from '../../../shared/github/repositories/repository-identity-key'
import { ghExecFileAsync } from '../../git/command-runner/hosted-cli/gh-exec-file'
import { extractExecError } from '../../git/command-runner/process-capture/exec-error'
import { noteRepositoryRateLimitSpend, repositoryRateLimitGuard } from '../api/rate-limit'
import { withGitHubOperationSlot } from '../execution/github-operation-slots'
import { isGitHubHostAuthenticatedForGlobalCli } from '../repositories/github-enterprise-repository'

const NOTIFICATION_GH_TIMEOUT_MS = 30_000

export type NotificationRequestResult =
  | { ok: true; stdout: string; host: string }
  | { ok: false; error: GitHubNotificationError }

export function classifyNotificationError(stderr: string, host: string): GitHubNotificationError {
  const s = stderr.toLowerCase()
  if (
    s.includes('authentication required') ||
    s.includes('not logged in') ||
    s.includes('gh auth login') ||
    s.includes('http 401')
  ) {
    return {
      type: 'auth_required',
      message: `Sign in to GitHub to load notifications. Run \`${ghAuthLoginCommand(host)}\`.`,
      host
    }
  }
  if (s.includes('rate limit')) {
    return { type: 'rate_limited', message: 'GitHub rate limit hit. Try again in a few minutes.' }
  }
  // Fine-grained tokens and tokens without the notifications/repo scope get 403/404 here.
  if (
    s.includes('http 403') ||
    s.includes('http 404') ||
    s.includes('resource not accessible') ||
    s.includes('missing required scope')
  ) {
    return {
      type: 'scope_missing',
      message: `GitHub notifications need a classic token with the notifications or repo scope. Run \`gh auth refresh --hostname ${host} --scopes notifications\`.`,
      host
    }
  }
  if (
    s.includes('timeout') ||
    s.includes('no such host') ||
    s.includes('network') ||
    s.includes('could not resolve host') ||
    s.includes('dial tcp')
  ) {
    return { type: 'network_error', message: 'Network error — check your connection.' }
  }
  const firstLine =
    stderr
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''
  const safe = firstLine.length > 200 ? `${firstLine.slice(0, 200)}…` : firstLine
  return {
    type: 'unknown',
    message: safe ? `GitHub request failed: ${safe}` : 'GitHub request failed.'
  }
}

/** Notifications are account-level, so the host is pinned directly instead of resolved from a repo. */
export async function runNotificationRequest(
  args: string[],
  requestedHost: string | undefined
): Promise<NotificationRequestResult> {
  const host = githubProjectHost(requestedHost).toLowerCase()
  // Verify Enterprise hosts before sending ambient credentials to them.
  if (!isDefaultGitHubHost(host) && !(await isGitHubHostAuthenticatedForGlobalCli(host))) {
    return {
      ok: false,
      error: {
        type: 'auth_required',
        message: `GitHub CLI is not authenticated to ${host}. Run ${ghAuthLoginCommand(host)}.`,
        host
      }
    }
  }
  const quota = { host }
  const guard = repositoryRateLimitGuard(quota, 'core')
  if (guard.blocked) {
    return {
      ok: false,
      error: {
        type: 'rate_limited',
        message: `GitHub rate limit nearly exhausted (${guard.remaining}/${guard.limit} left).`
      }
    }
  }
  return withGitHubOperationSlot(
    async () => {
      noteRepositoryRateLimitSpend(quota, 'core')
      const { stdout } = await ghExecFileAsync(args, {
        encoding: 'utf-8',
        host,
        timeout: NOTIFICATION_GH_TIMEOUT_MS
      })
      return { ok: true, stdout, host }
    },
    (err) => {
      const { stderr } = extractExecError(err)
      return { ok: false, error: classifyNotificationError(stderr, host) }
    }
  )
}
