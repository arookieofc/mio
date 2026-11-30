import type { GithubNotificationsApi } from '../../../../../shared/desktop-api/api/github/github-notifications-api'
import type {
  GitHubNotificationMutationResult,
  ListGitHubNotificationsResult
} from '../../../../../shared/github/notifications/notification-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'

export const GITHUB_NOTIFICATION_RPC_METHODS = {
  getNotifications: 'github.getNotifications',
  markNotificationRead: 'github.markNotificationRead',
  markNotificationDone: 'github.markNotificationDone',
  markAllNotificationsRead: 'github.markAllNotificationsRead'
} as const satisfies Record<keyof GithubNotificationsApi, string>

export function createGitHubNotificationsApi(): GithubNotificationsApi {
  return {
    getNotifications: (args) =>
      callRuntimeResult<ListGitHubNotificationsResult>(
        GITHUB_NOTIFICATION_RPC_METHODS.getNotifications,
        args ?? {}
      ),
    markNotificationRead: (args) =>
      callRuntimeResult<GitHubNotificationMutationResult>(
        GITHUB_NOTIFICATION_RPC_METHODS.markNotificationRead,
        args
      ),
    markNotificationDone: (args) =>
      callRuntimeResult<GitHubNotificationMutationResult>(
        GITHUB_NOTIFICATION_RPC_METHODS.markNotificationDone,
        args
      ),
    markAllNotificationsRead: (args) =>
      callRuntimeResult<GitHubNotificationMutationResult>(
        GITHUB_NOTIFICATION_RPC_METHODS.markAllNotificationsRead,
        args ?? {}
      )
  }
}
