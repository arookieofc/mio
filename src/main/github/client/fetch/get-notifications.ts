import type {
  GitHubNotification,
  ListGitHubNotificationsArgs,
  ListGitHubNotificationsResult
} from '../../../../shared/github/notifications/notification-types'
import { mapGitHubNotification, type RawGitHubNotification } from '../map/notification-response'
import { runNotificationRequest } from '../notification-request'

const NOTIFICATIONS_PER_PAGE = 50
// Two pages cover a triage session without draining core quota on every refresh.
const NOTIFICATIONS_MAX_PAGES = 2

export async function listGitHubNotifications(
  args: ListGitHubNotificationsArgs = {}
): Promise<ListGitHubNotificationsResult> {
  const notifications: GitHubNotification[] = []
  const seen = new Set<string>()
  let resolvedHost: string | null = null
  let hasMore = false
  for (let page = 1; page <= NOTIFICATIONS_MAX_PAGES; page += 1) {
    const query = new URLSearchParams({
      all: args.all === true ? 'true' : 'false',
      participating: args.participating === true ? 'true' : 'false',
      per_page: String(NOTIFICATIONS_PER_PAGE),
      page: String(page)
    })
    const result = await runNotificationRequest(
      ['api', '--method', 'GET', `notifications?${query.toString()}`],
      args.host
    )
    if (!result.ok) {
      // A later page failing still leaves a usable first page.
      if (page > 1) {
        hasMore = true
        break
      }
      return result
    }
    resolvedHost = result.host
    let rows: RawGitHubNotification[]
    try {
      const parsed: unknown = JSON.parse(result.stdout)
      rows = Array.isArray(parsed) ? parsed : []
    } catch {
      return {
        ok: false,
        error: { type: 'unknown', message: 'Could not read the GitHub notifications response.' }
      }
    }
    for (const row of rows) {
      const mapped = mapGitHubNotification(row, result.host)
      if (mapped && !seen.has(mapped.id)) {
        seen.add(mapped.id)
        notifications.push(mapped)
      }
    }
    hasMore = rows.length === NOTIFICATIONS_PER_PAGE
    if (!hasMore) {
      break
    }
  }
  return {
    ok: true,
    notifications,
    hasMore,
    host: resolvedHost ?? (args.host?.trim().toLowerCase() || 'github.com')
  }
}
