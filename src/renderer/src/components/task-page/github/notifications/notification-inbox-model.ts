import type { Translate } from '@/i18n/use-translate'
import type {
  GitHubNotification,
  GitHubNotificationReason,
  GitHubNotificationRepository
} from '../../../../../../shared/github/notifications/notification-types'

export type NotificationReasonFilter =
  | 'all'
  | 'mention'
  | 'review_requested'
  | 'assign'
  | 'participating'

export type NotificationReadFilter = 'all' | 'unread'

export type NotificationRepoGroup = {
  repository: GitHubNotificationRepository
  notifications: GitHubNotification[]
  unreadCount: number
}

const REASONS_BY_FILTER: Record<
  Exclude<NotificationReasonFilter, 'all'>,
  ReadonlySet<GitHubNotificationReason>
> = {
  mention: new Set(['mention', 'team_mention']),
  review_requested: new Set(['review_requested']),
  assign: new Set(['assign']),
  participating: new Set(['comment', 'mention', 'team_mention'])
}

export function getNotificationReasonFilters(
  t: Translate
): { id: NotificationReasonFilter; label: string }[] {
  return [
    {
      id: 'all',
      label: t('auto.components.TaskPage.githubNotificationsInbox', 'Inbox')
    },
    {
      id: 'assign',
      label: t('auto.components.TaskPage.githubNotificationsReasonAssign', 'Assigned')
    },
    {
      id: 'participating',
      label: t('auto.components.TaskPage.githubNotificationsFilterParticipating', 'Participating')
    },
    {
      id: 'review_requested',
      label: t('auto.components.TaskPage.githubNotificationsReasonReview', 'Review requested')
    },
    {
      id: 'mention',
      label: t('auto.components.TaskPage.githubNotificationsReasonMention', 'Mentioned')
    }
  ]
}

export function getNotificationReasonLabel(reason: GitHubNotificationReason, t: Translate): string {
  switch (reason) {
    case 'mention':
    case 'team_mention':
      return t('auto.components.TaskPage.githubNotificationsReasonMention', 'Mentioned')
    case 'review_requested':
      return t('auto.components.TaskPage.githubNotificationsReasonReview', 'Review requested')
    case 'assign':
      return t('auto.components.TaskPage.githubNotificationsReasonAssign', 'Assigned')
    case 'author':
      return t('auto.components.TaskPage.githubNotificationsReasonAuthor', 'Author')
    case 'comment':
      return t('auto.components.TaskPage.githubNotificationsReasonComment', 'Commented')
    case 'subscribed':
    case 'manual':
      return t('auto.components.TaskPage.githubNotificationsReasonSubscribed', 'Subscribed')
    case 'state_change':
      return t('auto.components.TaskPage.githubNotificationsReasonStateChange', 'State change')
    case 'ci_activity':
      return t('auto.components.TaskPage.githubNotificationsReasonCi', 'CI activity')
    case 'security_alert':
    case 'security_advisory_credit':
      return t('auto.components.TaskPage.githubNotificationsReasonSecurity', 'Security')
    case 'approval_requested':
    case 'invitation':
    case 'member_feature_requested':
    default:
      return reason.replace(/_/g, ' ')
  }
}

export function filterNotifications(
  notifications: readonly GitHubNotification[],
  reasonFilter: NotificationReasonFilter,
  readFilter: NotificationReadFilter,
  repositoryKey: string | null = null
): GitHubNotification[] {
  const reasons = reasonFilter === 'all' ? null : REASONS_BY_FILTER[reasonFilter]
  return notifications.filter(
    (notification) =>
      (readFilter === 'all' || notification.unread) &&
      (!reasons || reasons.has(notification.reason)) &&
      (repositoryKey === null ||
        notificationRepositoryScopeKey(notification.repository) === repositoryKey)
  )
}

export function getNotificationRepositories(
  notifications: readonly GitHubNotification[],
  selected: GitHubNotificationRepository | null
): GitHubNotificationRepository[] {
  const repositories = new Map<string, GitHubNotificationRepository>()
  // Keep the active scope selectable after its last thread leaves the inbox.
  if (selected) {
    repositories.set(notificationRepositoryScopeKey(selected), selected)
  }
  for (const { repository } of notifications) {
    repositories.set(notificationRepositoryScopeKey(repository), repository)
  }
  return [...repositories.values()].sort((left, right) =>
    left.fullName.localeCompare(right.fullName)
  )
}

/** Repositories ordered by their newest notification, each group newest first. */
export function groupNotificationsByRepository(
  notifications: readonly GitHubNotification[]
): NotificationRepoGroup[] {
  const groups = new Map<string, NotificationRepoGroup>()
  const sorted = [...notifications].sort((left, right) =>
    right.updatedAt.localeCompare(left.updatedAt)
  )
  for (const notification of sorted) {
    const key = notificationRepositoryScopeKey(notification.repository)
    const group = groups.get(key)
    if (group) {
      group.notifications.push(notification)
      group.unreadCount += notification.unread ? 1 : 0
    } else {
      groups.set(key, {
        repository: notification.repository,
        notifications: [notification],
        unreadCount: notification.unread ? 1 : 0
      })
    }
  }
  return [...groups.values()]
}

export function notificationRepositoryKey(repository: GitHubNotificationRepository): string {
  return repository.fullName.toLowerCase()
}

export function notificationRepositoryScopeKey(repository: GitHubNotificationRepository): string {
  return `${notificationRepositoryHost(repository)}/${notificationRepositoryKey(repository)}`
}

/** github.com, or the Enterprise host named by the repository's web URL. */
export function notificationRepositoryHost(repository: GitHubNotificationRepository): string {
  try {
    return new URL(repository.htmlUrl).host.toLowerCase()
  } catch {
    return 'github.com'
  }
}
