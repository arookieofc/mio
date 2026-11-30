import { useState } from 'react'
import { AlertCircle, ChevronRight, MailOpen } from 'lucide-react'
import { RailPageScroll } from '@/components/rail-page/RailPage'
import { RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { Button } from '@/components/ui/button'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type {
  GitHubNotification,
  GitHubNotificationError
} from '../../../../../../shared/github/notifications/notification-types'
import {
  filterNotifications,
  getNotificationReasonFilters,
  groupNotificationsByRepository,
  notificationRepositoryKey,
  type NotificationReadFilter,
  type NotificationReasonFilter
} from './notification-inbox-model'
import { NotificationRow } from './NotificationRow'

export type NotificationListProps = {
  notifications: GitHubNotification[]
  hasMore: boolean
  loading: boolean
  error: GitHubNotificationError | null
  onRefresh: () => void
  onOpen: (notification: GitHubNotification, event: React.MouseEvent | null) => void
  onOpenExternal: (notification: GitHubNotification, event: React.MouseEvent) => void
  onMarkRead: (notification: GitHubNotification) => void
  onMarkDone: (notification: GitHubNotification) => void
  onMarkAllRead: () => void
  initialReadFilter?: NotificationReadFilter
}

function FilterChip({
  label,
  active,
  onSelect
}: {
  label: string
  active: boolean
  onSelect: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        'rounded-md border px-2.5 py-1 text-xs font-medium transition',
        active
          ? 'border-border/50 bg-foreground/90 text-background shadow-xs'
          : 'border-border/60 bg-background text-foreground shadow-xs hover:bg-muted/60'
      )}
    >
      {label}
    </button>
  )
}

function errorCopy(error: GitHubNotificationError, t: Translate): string {
  switch (error.type) {
    case 'scope_missing':
      return t(
        'auto.components.TaskPage.githubNotificationsScopeMissing',
        'The GitHub CLI token cannot read notifications. Run `gh auth refresh -s notifications` and refresh.'
      )
    case 'auth_required':
      return t(
        'auto.components.TaskPage.githubNotificationsAuthRequired',
        'Sign in with `gh auth login` to see GitHub notifications.'
      )
    case 'rate_limited':
      return t(
        'auto.components.TaskPage.githubNotificationsRateLimited',
        'GitHub rate limit reached. Try again in a few minutes.'
      )
    case 'network_error':
    case 'unknown':
      return error.message
  }
}

function LoadingRows(): React.JSX.Element {
  return (
    <div className="divide-y divide-border/40">
      {Array.from({ length: 10 }).map((_, index) => (
        <div key={index} className="flex items-center gap-2.5 rail-page-row-gutter py-2.5">
          <div className="size-4 animate-pulse rounded bg-muted/70" />
          <div className="flex flex-1 flex-col gap-1.5">
            <div className="h-3.5 w-3/5 animate-pulse rounded bg-muted/70" />
            <div className="h-3 w-40 animate-pulse rounded bg-muted/60" />
          </div>
          <div className="h-3 w-16 animate-pulse rounded bg-muted/60" />
        </div>
      ))}
    </div>
  )
}

export function TaskPageGitHubNotificationList({
  notifications,
  hasMore,
  loading,
  error,
  onRefresh,
  onOpen,
  onOpenExternal,
  onMarkRead,
  onMarkDone,
  onMarkAllRead,
  initialReadFilter = 'unread'
}: NotificationListProps): React.JSX.Element {
  const t = useTranslate()
  const [reasonFilter, setReasonFilter] = useState<NotificationReasonFilter>('all')
  const [readFilter, setReadFilter] = useState<NotificationReadFilter>(initialReadFilter)
  const [collapsedRepos, setCollapsedRepos] = useState<ReadonlySet<string>>(() => new Set())
  const groups = groupNotificationsByRepository(
    filterNotifications(notifications, reasonFilter, readFilter)
  )
  const unreadTotal = notifications.filter((notification) => notification.unread).length
  const toggleRepo = (key: string): void => {
    setCollapsedRepos((current) => {
      const next = new Set(current)
      if (!next.delete(key)) {
        next.add(key)
      }
      return next
    })
  }
  const showSkeleton = loading && notifications.length === 0 && !error
  return (
    <div className="flex min-h-0 max-h-full flex-col overflow-hidden bg-background">
      <div className="flex flex-none flex-wrap items-center gap-2 border-b border-border/50 rail-page-row-gutter py-2">
        <div
          role="group"
          aria-label={t('auto.components.TaskPage.githubNotificationsReadFilter', 'Read state')}
          className="flex items-center gap-1.5"
        >
          <FilterChip
            label={t('auto.components.TaskPage.githubNotificationsFilterUnread', 'Unread')}
            active={readFilter === 'unread'}
            onSelect={() => setReadFilter('unread')}
          />
          <FilterChip
            label={t('auto.components.TaskPage.githubNotificationsFilterAll', 'All')}
            active={readFilter === 'all'}
            onSelect={() => setReadFilter('all')}
          />
        </div>
        <span aria-hidden className="h-4 w-px bg-border" />
        <div
          role="group"
          aria-label={t('auto.components.TaskPage.githubNotificationsReasonFilter', 'Reason')}
          className="flex flex-wrap items-center gap-1.5"
        >
          {getNotificationReasonFilters(t).map((filter) => (
            <FilterChip
              key={filter.id}
              label={filter.label}
              active={reasonFilter === filter.id}
              onSelect={() => setReasonFilter(filter.id)}
            />
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="toolbar"
            disabled={unreadTotal === 0}
            onClick={onMarkAllRead}
          >
            <MailOpen className="size-3.5" />
            {t('auto.components.TaskPage.githubNotificationsMarkAllRead', 'Mark all as read')}
          </Button>
          <RailPageRefreshButton
            label={t(
              'auto.components.TaskPage.githubNotificationsRefresh',
              'Refresh notifications'
            )}
            busy={loading}
            onRefresh={onRefresh}
          />
        </div>
      </div>
      {error ? (
        <div
          role="alert"
          className="flex flex-none items-start gap-2 border-b border-border/50 rail-page-row-gutter py-2 text-xs text-destructive"
        >
          <AlertCircle className="mt-px size-3.5 shrink-0" />
          <span className="min-w-0 break-words">{errorCopy(error, t)}</span>
        </div>
      ) : null}
      <RailPageScroll className="min-h-0 flex-initial overflow-y-auto scrollbar-sleek">
        {showSkeleton ? <LoadingRows /> : null}
        {!showSkeleton && !error && groups.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-muted-foreground">
            {readFilter === 'unread' && reasonFilter === 'all'
              ? t(
                  'auto.components.TaskPage.githubNotificationsEmptyUnread',
                  'No unread notifications.'
                )
              : t(
                  'auto.components.TaskPage.githubNotificationsEmptyFiltered',
                  'No notifications match these filters.'
                )}
          </div>
        ) : null}
        {groups.map((group) => {
          const key = notificationRepositoryKey(group.repository)
          const collapsed = collapsedRepos.has(key)
          return (
            <section key={key} className="border-b border-border/40 last:border-b-0">
              <button
                type="button"
                aria-expanded={!collapsed}
                onClick={() => toggleRepo(key)}
                className="sticky top-0 z-10 flex w-full items-center gap-2 bg-background rail-page-row-gutter py-1.5 text-left text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset outline-none"
              >
                <ChevronRight
                  className={cn(
                    'size-3.5 shrink-0 transition-transform',
                    !collapsed && 'rotate-90'
                  )}
                />
                {group.repository.ownerAvatarUrl ? (
                  <img
                    src={group.repository.ownerAvatarUrl}
                    alt=""
                    className="size-4 shrink-0 rounded-sm"
                  />
                ) : null}
                <span className="min-w-0 truncate">{group.repository.fullName}</span>
                <span className="text-muted-foreground tabular-nums">
                  {group.unreadCount > 0
                    ? t(
                        'auto.components.TaskPage.githubNotificationsUnreadCount',
                        '{{count}} unread',
                        {
                          count: group.unreadCount
                        }
                      )
                    : group.notifications.length}
                </span>
              </button>
              {collapsed ? null : (
                <div className="divide-y divide-border/40">
                  {group.notifications.map((notification) => (
                    <NotificationRow
                      key={notification.id}
                      notification={notification}
                      onOpen={onOpen}
                      onOpenExternal={onOpenExternal}
                      onMarkRead={onMarkRead}
                      onMarkDone={onMarkDone}
                    />
                  ))}
                </div>
              )}
            </section>
          )
        })}
        {hasMore && groups.length > 0 ? (
          <div className="px-4 py-3 text-center text-xs text-muted-foreground">
            {t(
              'auto.components.TaskPage.githubNotificationsHasMore',
              'Showing the 100 most recent notifications.'
            )}
          </div>
        ) : null}
      </RailPageScroll>
    </div>
  )
}
