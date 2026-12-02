import type {
  GitHubNotificationMutationResult,
  GitHubNotificationThreadArgs,
  MarkAllGitHubNotificationsReadArgs
} from '../../../../shared/github/notifications/notification-types'
import { runNotificationRequest } from '../notification-request'

function threadEndpoint(threadId: string): string | null {
  const id = threadId.trim()
  // Thread ids are numeric; reject anything that could rewrite the API path.
  return /^\d+$/.test(id) ? `notifications/threads/${id}` : null
}

const INVALID_THREAD: GitHubNotificationMutationResult = {
  ok: false,
  error: { type: 'unknown', message: 'Invalid notification thread id.' }
}

export async function markGitHubNotificationRead(
  args: GitHubNotificationThreadArgs
): Promise<GitHubNotificationMutationResult> {
  const endpoint = threadEndpoint(args.threadId)
  if (!endpoint) {
    return INVALID_THREAD
  }
  const result = await runNotificationRequest(['api', '--method', 'PATCH', endpoint], args.host)
  return result.ok ? { ok: true } : result
}

/** GitHub's "Done": removes the thread from the inbox until new activity arrives. */
export async function markGitHubNotificationDone(
  args: GitHubNotificationThreadArgs
): Promise<GitHubNotificationMutationResult> {
  const endpoint = threadEndpoint(args.threadId)
  if (!endpoint) {
    return INVALID_THREAD
  }
  const result = await runNotificationRequest(['api', '--method', 'DELETE', endpoint], args.host)
  return result.ok ? { ok: true } : result
}

export async function markAllGitHubNotificationsRead(
  args: MarkAllGitHubNotificationsReadArgs = {}
): Promise<GitHubNotificationMutationResult> {
  const parsed = args.lastReadAt ? Date.parse(args.lastReadAt) : Date.now()
  if (Number.isNaN(parsed)) {
    return { ok: false, error: { type: 'unknown', message: 'Invalid last read timestamp.' } }
  }
  const lastReadAt = new Date(parsed).toISOString()
  const result = await runNotificationRequest(
    [
      'api',
      '--method',
      'PUT',
      'notifications',
      '-f',
      `last_read_at=${lastReadAt}`,
      '-F',
      'read=true'
    ],
    args.host
  )
  return result.ok ? { ok: true } : result
}
