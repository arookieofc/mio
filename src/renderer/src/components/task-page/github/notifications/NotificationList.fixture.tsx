import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type {
  GitHubNotification,
  GitHubNotificationSubject
} from '../../../../../../shared/github/notifications/notification-types'
import { TaskPageGitHubNotificationList, type NotificationListProps } from './NotificationList'

const MINUTE = 60_000

function notification(
  id: string,
  fullName: string,
  overrides: Omit<Partial<GitHubNotification>, 'subject'> & {
    subject?: Partial<GitHubNotificationSubject>
  }
): GitHubNotification {
  const [owner, name] = fullName.split('/')
  const { subject, ...rest } = overrides
  return {
    id,
    unread: true,
    reason: 'subscribed',
    updatedAt: new Date(Date.now() - Number(id) * 37 * MINUTE).toISOString(),
    lastReadAt: null,
    repository: {
      owner,
      name,
      fullName,
      private: false,
      htmlUrl: `https://github.com/${fullName}`,
      ownerAvatarUrl: null
    },
    ...rest,
    subject: {
      title: 'Untitled',
      type: 'Issue',
      apiUrl: null,
      latestCommentApiUrl: null,
      htmlUrl: `https://github.com/${fullName}`,
      number: null,
      ...subject
    }
  }
}

const NOTIFICATIONS: GitHubNotification[] = [
  notification('1', 'stablyai/orca', {
    reason: 'review_requested',
    subject: { title: 'Add GitHub notifications inbox to Tasks', type: 'PullRequest', number: 1842 }
  }),
  notification('2', 'stablyai/orca', {
    reason: 'mention',
    subject: { title: 'Terminal scrollback is lost after reconnecting over SSH', number: 1799 }
  }),
  notification('3', 'stablyai/orca', {
    unread: false,
    reason: 'comment',
    subject: { title: 'Support Windows ARM64 builds', type: 'PullRequest', number: 1751 }
  }),
  notification('4', 'vercel/next.js', {
    reason: 'subscribed',
    subject: { title: 'v16.2.0', type: 'Release' }
  }),
  notification('5', 'vercel/next.js', {
    unread: false,
    reason: 'ci_activity',
    subject: { title: 'CI workflow run failed for main', type: 'CheckSuite' }
  }),
  notification('6', 'microsoft/vscode', {
    reason: 'assign',
    subject: { title: 'Accessibility: focus ring missing on tree items', number: 241077 }
  })
]

const noop = (): void => {}

function listProps(overrides: Partial<NotificationListProps>): NotificationListProps {
  return {
    notifications: NOTIFICATIONS,
    hasMore: false,
    loading: false,
    error: null,
    onRefresh: noop,
    onOpen: noop,
    onOpenExternal: noop,
    onMarkRead: noop,
    onMarkDone: noop,
    onMarkAllRead: noop,
    ...overrides
  }
}

export const unread = defineFixture({
  width: 900,
  render: () => <TaskPageGitHubNotificationList {...listProps({})} />
})

export const all = defineFixture({
  width: 900,
  render: () => (
    <TaskPageGitHubNotificationList {...listProps({ initialReadFilter: 'all', hasMore: true })} />
  )
})

export const repositoryInbox = defineFixture({
  width: 480,
  render: () => (
    <TaskPageGitHubNotificationList
      {...listProps({
        notifications: NOTIFICATIONS.filter(
          ({ repository }) => repository.fullName === 'stablyai/orca'
        ),
        readFilter: 'all'
      })}
    />
  )
})

export const loading = defineFixture({
  width: 900,
  render: () => (
    <TaskPageGitHubNotificationList {...listProps({ notifications: [], loading: true })} />
  )
})

export const scopeMissing = defineFixture({
  width: 900,
  render: () => (
    <TaskPageGitHubNotificationList
      {...listProps({
        notifications: [],
        error: { type: 'scope_missing', message: 'missing notifications scope' }
      })}
    />
  )
})

export const empty = defineFixture({
  width: 900,
  render: () => <TaskPageGitHubNotificationList {...listProps({ notifications: [] })} />
})
