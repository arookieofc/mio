import { useId, useLayoutEffect, useRef, useState } from 'react'
import { AlertCircle, BookMarked, ChevronRight, MailOpen } from 'lucide-react'
import { RailPageScroll } from '@/components/rail-page/RailPage'
import { RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { Badge } from '@/components/ui/badge'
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
  notificationRepositoryHost,
  notificationRepositoryScopeKey,
  type NotificationReadFilter,
  type NotificationReasonFilter
} from './notification-inbox-model'
import { NotificationRow, type NotificationRowHandlers } from './NotificationRow'
import { TextTooltip } from '@/components/ui/tooltip'

export type NotificationListProps = {
  notifications: GitHubNotification[]
  hasMore: boolean
  loading: boolean
  error: GitHubNotificationError | null
  onRefresh: () => void
  onMarkAllRead: () => void
  initialReadFilter?: NotificationReadFilter
  /** The inbox supplies its own toolbar and repository/reason scope. */
  readFilter?: NotificationReadFilter
} & NotificationRowHandlers

type NotificationRowFocus = {
  control: HTMLElement
  targets: (HTMLButtonElement | undefined)[]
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
    <Button
      variant={active ? 'secondary' : 'ghost-inset'}
      size="toolbar"
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className="h-auto min-h-7 max-w-full whitespace-normal"
    >
      {label}
    </Button>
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
    <div aria-hidden="true" className="divide-y divide-border/50">
      {Array.from({ length: 10 }).map((_, index) => (
        <div key={index} className="flex min-h-12 items-center gap-2.5 rail-page-row-gutter py-2.5">
          <div className="ms-4 size-4 shrink-0 rounded bg-muted motion-safe:animate-pulse" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="h-3.5 w-3/5 rounded bg-muted motion-safe:animate-pulse" />
            <div className="h-2.5 w-24 max-w-full rounded bg-muted motion-safe:animate-pulse" />
          </div>
          <div className="hidden h-2.5 w-16 rounded bg-muted motion-safe:animate-pulse @xl/notifications:block" />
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
  onMarkAllRead,
  onOpen,
  onOpenExternal,
  onMarkRead,
  onMarkDone,
  initialReadFilter = 'unread',
  readFilter: inboxReadFilter
}: NotificationListProps): React.JSX.Element {
  const t = useTranslate()
  const listId = useId()
  const scrollRef = useRef<HTMLDivElement>(null)
  const rowFocusRef = useRef<NotificationRowFocus | null>(null)
  const [reasonFilter, setReasonFilter] = useState<NotificationReasonFilter>('all')
  const [listReadFilter, setReadFilter] = useState<NotificationReadFilter>(initialReadFilter)
  const readFilter = inboxReadFilter ?? listReadFilter
  const [collapsedRepos, setCollapsedRepos] = useState<ReadonlySet<string>>(() => new Set())
  const groups = groupNotificationsByRepository(
    filterNotifications(
      notifications,
      inboxReadFilter === undefined ? reasonFilter : 'all',
      readFilter
    )
  )

  const rememberRowFocus = (event: React.FocusEvent<HTMLElement>): void => {
    const row = event.target.closest('li')
    if (!row) {
      rowFocusRef.current = null
      return
    }
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>(
        '[data-notification-open]:not([hidden] *)'
      )
    )
    const index = controls.findIndex((control) => row.contains(control))
    rowFocusRef.current = {
      control: event.target,
      targets: [controls[index], controls[index + 1], controls[index - 1]]
    }
  }

  // Read and Done can remove the focused button or the whole row.
  useLayoutEffect(() => {
    const focus = rowFocusRef.current
    if (!focus || focus.control.isConnected) {
      return
    }
    rowFocusRef.current = null
    const { ownerDocument } = focus.control
    if (ownerDocument.activeElement === ownerDocument.body) {
      const target =
        focus.targets.find((button) => button?.isConnected && !button.closest('[hidden]')) ??
        scrollRef.current
      target?.focus()
    }
  })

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
    <div className="@container/notifications flex min-h-0 min-w-0 max-h-full flex-col overflow-hidden bg-background">
      {inboxReadFilter === undefined ? (
        <div className="flex flex-none flex-wrap items-center gap-2 border-b border-border/50 rail-page-row-gutter py-2">
          <div
            role="group"
            aria-label={t('auto.components.TaskPage.githubNotificationsReadFilter', 'Read state')}
            className="flex min-w-0 flex-wrap items-center gap-0.5 rounded-md border border-border p-0.5"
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
          <div
            role="group"
            aria-label={t('auto.components.TaskPage.githubNotificationsReasonFilter', 'Reason')}
            className="flex min-w-0 flex-wrap items-center gap-0.5"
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
            {reasonFilter === 'all' ? (
              <Button
                type="button"
                variant="outline"
                size="toolbar"
                disabled={
                  loading || !!error || !notifications.some((notification) => notification.unread)
                }
                onClick={onMarkAllRead}
              >
                <MailOpen aria-hidden="true" className="size-3.5" />
                {t('auto.components.TaskPage.githubNotificationsMarkAllRead', 'Mark all as read')}
              </Button>
            ) : null}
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
      ) : null}
      {error ? (
        <div
          role="alert"
          className="flex flex-none items-start gap-2 border-b border-border/50 rail-page-row-gutter py-2 text-xs text-destructive"
        >
          <AlertCircle aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          <span className="min-w-0 break-words">{errorCopy(error, t)}</span>
        </div>
      ) : null}
      <RailPageScroll
        ref={scrollRef}
        role="region"
        aria-label={t('auto.components.TaskPage.githubNotifications', 'Notifications')}
        aria-busy={showSkeleton}
        tabIndex={-1}
        className="min-h-0 flex-initial overflow-y-auto scroll-pt-10 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset scrollbar-sleek"
        onFocusCapture={rememberRowFocus}
      >
        {showSkeleton ? <LoadingRows /> : null}
        {!showSkeleton && !error && groups.length === 0 ? (
          <div className="px-4 py-12 text-center text-sm text-muted-foreground">
            {readFilter === 'unread' && reasonFilter === 'all' && inboxReadFilter === undefined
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
          const { repository } = group
          const host = notificationRepositoryHost(repository)
          const key = notificationRepositoryScopeKey(repository)
          const groupId = `${listId}-${key}`
          const collapsed = collapsedRepos.has(key)
          return (
            <section key={key} className="border-t border-border first:border-t-0">
              <h2
                className={cn(
                  'sticky top-0 z-10 bg-background',
                  !collapsed && 'border-b border-border'
                )}
              >
                <Button
                  type="button"
                  variant="ghost-inset"
                  size="inline"
                  aria-expanded={!collapsed}
                  aria-controls={groupId}
                  onClick={() => toggleRepo(key)}
                  className="h-9 w-full text-start"
                >
                  <span className="flex w-full min-w-0 items-center gap-2 rail-page-row-gutter">
                    <ChevronRight
                      aria-hidden="true"
                      className={cn(
                        'size-3.5 text-muted-foreground motion-safe:transition-transform',
                        !collapsed && 'rotate-90'
                      )}
                    />
                    {repository.ownerAvatarUrl ? (
                      <img
                        src={repository.ownerAvatarUrl}
                        alt=""
                        className="size-4 shrink-0 rounded-sm"
                      />
                    ) : (
                      <BookMarked aria-hidden="true" className="size-4 text-muted-foreground" />
                    )}
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      <TextTooltip text={repository.fullName}>
                        <span className="min-w-0 truncate font-semibold">
                          {repository.fullName}
                        </span>
                      </TextTooltip>
                      {host !== 'github.com' ? (
                        <TextTooltip text={host}>
                          <span className="max-w-1/2 min-w-0 truncate text-xs font-normal text-muted-foreground">
                            {host}
                          </span>
                        </TextTooltip>
                      ) : null}
                    </span>
                    {!hasMore ? (
                      <Badge variant="secondary">
                        {group.unreadCount > 0
                          ? t(
                              'auto.components.TaskPage.githubNotificationsUnreadCount',
                              '{{count}} unread',
                              { count: group.unreadCount }
                            )
                          : group.notifications.length}
                      </Badge>
                    ) : null}
                  </span>
                </Button>
              </h2>
              <ul id={groupId} hidden={collapsed} role="list" className="divide-y divide-border/50">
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
              </ul>
            </section>
          )
        })}
        {hasMore && !error ? (
          <div className="px-4 py-3 text-center text-xs text-muted-foreground">
            {t(
              'auto.components.TaskPage.githubNotificationsRecentOnly',
              'Only recent notifications are loaded.'
            )}
          </div>
        ) : null}
      </RailPageScroll>
    </div>
  )
}
