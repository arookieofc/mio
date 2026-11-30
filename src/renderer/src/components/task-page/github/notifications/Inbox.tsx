import { useCallback, useMemo, useRef } from 'react'
import type { TaskPageComposerActionsModel } from '../../use-task-page-composer-actions'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { lookupGitHubWorkItemByOwnerRepoForSource } from '@/lib/work-items/github/github-work-item-source-lookup'
import { taskSourceRuntimeTarget } from '@/lib/work-items/task-source-runtime-target'
import { useRepoSlugIndex } from '@/lib/workspace/catalog/repo-slug-index'
import { getTaskPageRepoSourceContext } from '../../../../lib/work-items/task-repo-source-context'
import type { GitHubNotification } from '../../../../../../shared/github/notifications/notification-types'
import { notificationRepositoryHost } from './notification-inbox-model'
import { TaskPageGitHubNotificationList } from './NotificationList'
import { useGitHubNotifications } from './use-github-notifications'

type Props = { model: TaskPageComposerActionsModel }

export function TaskPageGitHubNotificationInbox({ model }: Props): React.JSX.Element {
  const { accountBackedTaskSourceHostId, setDialogWorkItem } = model
  const target = useMemo(
    () => taskSourceRuntimeTarget({ hostId: accountBackedTaskSourceHostId }),
    [accountBackedTaskSourceHostId]
  )
  const inbox = useGitHubNotifications(target)
  const { lookupSlug } = useRepoSlugIndex()
  const openingIdRef = useRef<string | null>(null)
  const { markRead } = inbox

  const openInOrca = useCallback(
    async (notification: GitHubNotification): Promise<boolean> => {
      const { subject, repository } = notification
      const type = subject.type === 'PullRequest' ? 'pr' : subject.type === 'Issue' ? 'issue' : null
      if (!type || !subject.number) {
        return false
      }
      const host = notificationRepositoryHost(repository)
      const candidates = lookupSlug(repository.fullName, host === 'github.com' ? undefined : host)
      // Prefer a clone on the inbox's own host so remote inboxes open remote rows.
      const repo =
        candidates.find(
          (candidate) =>
            getTaskPageRepoSourceContext(candidate, 'github')?.hostId ===
            accountBackedTaskSourceHostId
        ) ?? candidates[0]
      if (!repo) {
        return false
      }
      const item = await lookupGitHubWorkItemByOwnerRepoForSource({
        repoPath: repo.path,
        repoId: repo.id,
        sourceContext: getTaskPageRepoSourceContext(repo, 'github'),
        owner: repository.owner,
        repo: repository.name,
        ...(host === 'github.com' ? {} : { host }),
        number: subject.number,
        type
      }).catch(() => null)
      if (!item) {
        return false
      }
      setDialogWorkItem(item)
      return true
    },
    [accountBackedTaskSourceHostId, lookupSlug, setDialogWorkItem]
  )

  const handleOpen = useCallback(
    (notification: GitHubNotification, event: React.MouseEvent | null) => {
      if (openingIdRef.current === notification.id) {
        return
      }
      openingIdRef.current = notification.id
      const modifiers = event
        ? { metaKey: event.metaKey, ctrlKey: event.ctrlKey, shiftKey: event.shiftKey }
        : undefined
      void openInOrca(notification)
        .then((opened) => {
          if (!opened) {
            openAppHttpLink(notification.subject.htmlUrl, { event: modifiers })
          }
          markRead(notification)
        })
        .finally(() => {
          openingIdRef.current = null
        })
    },
    [markRead, openInOrca]
  )

  const handleOpenExternal = useCallback(
    (notification: GitHubNotification, event: React.MouseEvent) => {
      openAppHttpLink(notification.subject.htmlUrl, { event })
      markRead(notification)
    },
    [markRead]
  )

  return (
    <TaskPageGitHubNotificationList
      notifications={inbox.notifications}
      hasMore={inbox.hasMore}
      loading={inbox.loading}
      error={inbox.error}
      onRefresh={inbox.refresh}
      onOpen={handleOpen}
      onOpenExternal={handleOpenExternal}
      onMarkRead={markRead}
      onMarkDone={inbox.markDone}
      onMarkAllRead={inbox.markAllRead}
    />
  )
}
