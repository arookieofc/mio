import { useCallback, useMemo, useRef, useState } from 'react'
import {
  AtSign,
  BookOpen,
  Inbox as InboxIcon,
  MailOpen,
  MessagesSquare,
  UserRound
} from 'lucide-react'
import { RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import type { TaskPageComposerActionsModel } from '../../use-task-page-composer-actions'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { lookupGitHubWorkItemByOwnerRepoForSource } from '@/lib/work-items/github/github-work-item-source-lookup'
import { taskSourceRuntimeTarget } from '@/lib/work-items/task-source-runtime-target'
import { useRepoSlugIndex } from '@/lib/workspace/catalog/repo-slug-index'
import { getTaskPageRepoSourceContext } from '../../../../lib/work-items/task-repo-source-context'
import type {
  GitHubNotification,
  GitHubNotificationRepository
} from '../../../../../../shared/github/notifications/notification-types'
import {
  filterNotifications,
  getNotificationReasonFilters,
  getNotificationRepositories,
  notificationRepositoryHost,
  notificationRepositoryScopeKey,
  type NotificationReadFilter,
  type NotificationReasonFilter
} from './notification-inbox-model'
import { TaskPageGitHubNotificationList } from './NotificationList'
import { useGitHubNotifications } from './use-github-notifications'

type Props = { model: TaskPageComposerActionsModel }
type InboxFilters = {
  reason: NotificationReasonFilter
  read: NotificationReadFilter
  repository: GitHubNotificationRepository | null
}

const INITIAL_FILTERS: InboxFilters = { reason: 'all', read: 'all', repository: null }
const ALL_REPOSITORIES = 'all'
const REASON_ICONS = {
  all: InboxIcon,
  assign: UserRound,
  participating: MessagesSquare,
  review_requested: BookOpen,
  mention: AtSign
}

// Opening a PR or issue in Tasks temporarily unmounts the inbox.
const filtersByHost = new Map<
  TaskPageComposerActionsModel['accountBackedTaskSourceHostId'],
  InboxFilters
>()

export function TaskPageGitHubNotificationInbox({ model }: Props): React.JSX.Element {
  return <Inbox key={model.accountBackedTaskSourceHostId} model={model} />
}

function Inbox({ model }: Props): React.JSX.Element {
  const t = useTranslate()
  const { accountBackedTaskSourceHostId, setDialogWorkItem } = model
  const target = useMemo(
    () => taskSourceRuntimeTarget({ hostId: accountBackedTaskSourceHostId }),
    [accountBackedTaskSourceHostId]
  )
  const inbox = useGitHubNotifications(target)
  const { lookupSlug } = useRepoSlugIndex()
  const openingIdRef = useRef<string | null>(null)
  const { markRead } = inbox
  const [filters, setFilters] = useState(
    () => filtersByHost.get(accountBackedTaskSourceHostId) ?? INITIAL_FILTERS
  )
  const repositoryKey = filters.repository
    ? notificationRepositoryScopeKey(filters.repository)
    : null
  const reasonFilters = getNotificationReasonFilters(t)
  const repositories = useMemo(
    () => getNotificationRepositories(inbox.notifications, filters.repository),
    [filters.repository, inbox.notifications]
  )
  const scopedNotifications = useMemo(
    () => filterNotifications(inbox.notifications, filters.reason, 'all', repositoryKey),
    [filters.reason, inbox.notifications, repositoryKey]
  )
  const showMarkAllRead = filters.reason === 'all' && repositoryKey === null
  const canMarkAllRead =
    showMarkAllRead &&
    !inbox.loading &&
    !inbox.error &&
    inbox.notifications.some((notification) => notification.unread)

  const updateFilters = (patch: Partial<InboxFilters>): void => {
    const next = { ...filters, ...patch }
    filtersByHost.set(accountBackedTaskSourceHostId, next)
    setFilters(next)
  }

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

  const filtersLabel = t('auto.components.TaskPage.githubNotificationsFilters', 'Filters')
  const repositoryLabel = t('auto.components.TaskPage.githubNotificationsRepository', 'Repository')

  return (
    <div className="@container/inbox flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      <div className="flex min-h-0 min-w-0 flex-1">
        <nav
          aria-label={t('auto.components.TaskPage.githubNotifications', 'Notifications')}
          className="hidden w-48 shrink-0 flex-col gap-1 overflow-y-auto border-r border-border px-3 py-3 scrollbar-sleek @min-[44rem]/inbox:flex"
        >
          {reasonFilters.map(({ id, label }, index) => {
            const Icon = REASON_ICONS[id]
            const active = filters.reason === id
            return (
              <div key={id} className="shrink-0">
                {index === 1 ? (
                  <p className="mt-3 mb-1 px-2 text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
                    {filtersLabel}
                  </p>
                ) : null}
                <Button
                  type="button"
                  variant={active ? 'secondary' : 'ghost-inset'}
                  size="menu"
                  aria-current={active ? 'page' : undefined}
                  data-current={active || undefined}
                  className="w-full justify-start"
                  onClick={() => updateFilters({ reason: id })}
                >
                  <Icon aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </Button>
              </div>
            )
          })}
        </nav>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 border-b border-border rail-page-row-gutter">
            <ToggleGroup
              type="single"
              variant="underline"
              value={filters.read}
              onValueChange={(read) => {
                if (read === 'all' || read === 'unread') {
                  updateFilters({ read })
                }
              }}
              aria-label={t('auto.components.TaskPage.githubNotificationsReadFilter', 'Read state')}
              className="h-10"
            >
              <ToggleGroupItem value="all">
                {t('auto.components.TaskPage.githubNotificationsFilterAll', 'All')}
              </ToggleGroupItem>
              <ToggleGroupItem value="unread">
                {t('auto.components.TaskPage.githubNotificationsFilterUnread', 'Unread')}
              </ToggleGroupItem>
            </ToggleGroup>
            <div className="flex min-w-0 flex-wrap items-center gap-2 py-1">
              <Select
                value={filters.reason}
                onValueChange={(value) => {
                  const filter = reasonFilters.find(({ id }) => id === value)
                  if (filter) {
                    updateFilters({ reason: filter.id })
                  }
                }}
              >
                <SelectTrigger
                  size="xs"
                  aria-label={filtersLabel}
                  className="max-w-full @min-[44rem]/inbox:hidden"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" align="start">
                  {reasonFilters.map(({ id, label }) => (
                    <SelectItem key={id} value={id}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={repositoryKey ?? ALL_REPOSITORIES}
                disabled={repositories.length === 0}
                onValueChange={(value) =>
                  updateFilters({
                    repository:
                      repositories.find(
                        (repository) => notificationRepositoryScopeKey(repository) === value
                      ) ?? null
                  })
                }
              >
                <SelectTrigger size="xs" aria-label={repositoryLabel} className="max-w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent position="popper" align="start">
                  <SelectItem value={ALL_REPOSITORIES}>
                    {t(
                      'auto.components.TaskPage.githubNotificationsAllRepositories',
                      'All repositories'
                    )}
                  </SelectItem>
                  {repositories.map((repository) => {
                    const key = notificationRepositoryScopeKey(repository)
                    return (
                      <SelectItem key={key} value={key}>
                        {notificationRepositoryHost(repository) === 'github.com'
                          ? repository.fullName
                          : key}
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1 py-1">
              {showMarkAllRead ? (
                <Button
                  type="button"
                  variant="outline"
                  size="toolbar"
                  disabled={!canMarkAllRead}
                  onClick={inbox.markAllRead}
                >
                  <MailOpen aria-hidden="true" />
                  {t('auto.components.TaskPage.githubNotificationsMarkAllRead', 'Mark all as read')}
                </Button>
              ) : null}
              <RailPageRefreshButton
                label={t(
                  'auto.components.TaskPage.githubNotificationsRefresh',
                  'Refresh notifications'
                )}
                busy={inbox.loading}
                onRefresh={inbox.refresh}
              />
            </div>
          </div>
          <TaskPageGitHubNotificationList
            notifications={scopedNotifications}
            hasMore={inbox.hasMore}
            loading={inbox.loading}
            error={inbox.error}
            readFilter={filters.read}
            onRefresh={inbox.refresh}
            onMarkAllRead={inbox.markAllRead}
            onOpen={handleOpen}
            onOpenExternal={handleOpenExternal}
            onMarkRead={markRead}
            onMarkDone={inbox.markDone}
          />
        </div>
      </div>
    </div>
  )
}
