import type {
  GitHubNotificationMutationResult,
  GitHubNotificationThreadArgs,
  ListGitHubNotificationsArgs,
  ListGitHubNotificationsResult,
  MarkAllGitHubNotificationsReadArgs
} from '../../../github/notifications/notification-types'

export type GithubNotificationsApi = {
  getNotifications: (args?: ListGitHubNotificationsArgs) => Promise<ListGitHubNotificationsResult>
  markNotificationRead: (
    args: GitHubNotificationThreadArgs
  ) => Promise<GitHubNotificationMutationResult>
  markNotificationDone: (
    args: GitHubNotificationThreadArgs
  ) => Promise<GitHubNotificationMutationResult>
  markAllNotificationsRead: (
    args?: MarkAllGitHubNotificationsReadArgs
  ) => Promise<GitHubNotificationMutationResult>
}
