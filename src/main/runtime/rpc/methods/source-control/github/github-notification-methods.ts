import { defineMethod } from '../../../core'
import {
  ListNotifications,
  MarkAllNotificationsRead,
  NotificationThread
} from '../../../../../../shared/rpc-contract/github/github-notification-params'

export const GITHUB_NOTIFICATION_METHODS = [
  defineMethod({
    name: 'github.getNotifications',
    permission: 'workspace',
    params: ListNotifications,
    handler: async (params, { runtime }) => runtime.listGitHubNotifications(params)
  }),
  defineMethod({
    name: 'github.markNotificationRead',
    permission: 'workspace',
    params: NotificationThread,
    handler: async (params, { runtime }) => runtime.markGitHubNotificationRead(params)
  }),
  defineMethod({
    name: 'github.markNotificationDone',
    permission: 'workspace',
    params: NotificationThread,
    handler: async (params, { runtime }) => runtime.markGitHubNotificationDone(params)
  }),
  defineMethod({
    name: 'github.markAllNotificationsRead',
    permission: 'workspace',
    params: MarkAllNotificationsRead,
    handler: async (params, { runtime }) => runtime.markAllGitHubNotificationsRead(params)
  })
]
