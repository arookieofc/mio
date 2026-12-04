import {
  Bell,
  Check,
  CircleDot,
  ExternalLink,
  GitCommitHorizontal,
  GitPullRequest,
  MailOpen,
  MessagesSquare,
  ShieldAlert,
  Tag,
  Workflow
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TextTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { formatRelativeTime } from '../../task-page-source-context'
import type {
  GitHubNotification,
  GitHubNotificationSubjectType
} from '../../../../../../shared/github/notifications/notification-types'
import { getNotificationReasonLabel } from './notification-inbox-model'

export type NotificationRowHandlers = {
  onOpen: (notification: GitHubNotification, event: React.MouseEvent | null) => void
  onOpenExternal: (notification: GitHubNotification, event: React.MouseEvent) => void
  onMarkRead: (notification: GitHubNotification) => void
  onMarkDone: (notification: GitHubNotification) => void
}
function SubjectIcon({ type }: { type: GitHubNotificationSubjectType }): React.JSX.Element {
  const className = 'size-4'
  switch (type) {
    case 'PullRequest':
      return <GitPullRequest className={className} />
    case 'Issue':
      return <CircleDot className={className} />
    case 'Release':
      return <Tag className={className} />
    case 'Commit':
      return <GitCommitHorizontal className={className} />
    case 'Discussion':
      return <MessagesSquare className={className} />
    case 'RepositoryVulnerabilityAlert':
      return <ShieldAlert className={className} />
    case 'CheckSuite':
      return <Workflow className={className} />
    default:
      return <Bell className={className} />
  }
}

function RowAction({
  label,
  onClick,
  children,
  className
}: {
  label: string
  onClick: (event: React.MouseEvent) => void
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-on-accent-inset"
          size="icon-toolbar"
          aria-label={label}
          className={cn('pointer-coarse:size-11', className)}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

export function NotificationRow({
  notification,
  onOpen,
  onOpenExternal,
  onMarkRead,
  onMarkDone
}: { notification: GitHubNotification } & NotificationRowHandlers): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const { subject, unread, updatedAt } = notification
  return (
    <li
      data-unread={unread || undefined}
      className="flex min-w-0 flex-col gap-x-2 rail-page-row-gutter hover:bg-accent focus-within:bg-accent @sm/notifications:flex-row @sm/notifications:items-center"
    >
      <Button
        type="button"
        variant="ghost-inset"
        size="inline"
        data-notification-open=""
        onClick={(event) => onOpen(notification, event)}
        className="h-auto min-h-12 min-w-0 flex-1 justify-start text-start whitespace-normal"
      >
        <span className="grid w-full min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 py-2.5 font-normal">
          <span aria-hidden="true" className="flex items-center gap-2 pt-0.5 text-muted-foreground">
            <span className={cn('size-2 rounded-full', unread && 'bg-theme-accent')} />
            <SubjectIcon type={subject.type} />
          </span>
          <span className="grid min-w-0 items-center gap-y-0.5 @xl/notifications:grid-cols-[minmax(0,1fr)_auto] @xl/notifications:gap-x-4">
            <span className="min-w-0 leading-5 wrap-anywhere">
              {unread ? (
                <span className="sr-only">
                  {t('auto.components.TaskPage.githubNotificationsFilterUnread', 'Unread')}{' '}
                </span>
              ) : null}
              <span className={unread ? 'font-semibold' : undefined}>{subject.title}</span>
              {subject.number !== null ? (
                <span className="ms-1.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  #{subject.number}
                </span>
              ) : null}
            </span>
            <span className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-muted-foreground @xl/notifications:grid @xl/notifications:w-44 @xl/notifications:grid-cols-[minmax(0,1fr)_auto]">
              <span className="min-w-0 wrap-anywhere">
                {getNotificationReasonLabel(notification.reason, t)}
              </span>
              <TextTooltip text={new Date(updatedAt).toLocaleString(locale)}>
                <time dateTime={updatedAt} className="whitespace-nowrap tabular-nums">
                  {formatRelativeTime(updatedAt)}
                </time>
              </TextTooltip>
            </span>
          </span>
        </span>
      </Button>
      <span className="mb-1.5 grid shrink-0 grid-cols-3 gap-0.5 self-end @sm/notifications:mb-0 @sm/notifications:self-center">
        {unread ? (
          <RowAction
            label={t('auto.components.TaskPage.githubNotificationsMarkRead', 'Mark as read')}
            onClick={() => onMarkRead(notification)}
          >
            <MailOpen aria-hidden="true" />
          </RowAction>
        ) : null}
        <RowAction
          label={t('auto.components.TaskPage.githubNotificationsMarkDone', 'Mark as done')}
          onClick={() => onMarkDone(notification)}
          className="col-start-2"
        >
          <Check aria-hidden="true" />
        </RowAction>
        <RowAction
          label={t('auto.components.TaskPage.githubNotificationsOpenOnGitHub', 'Open on GitHub')}
          onClick={(event) => onOpenExternal(notification, event)}
        >
          <ExternalLink aria-hidden="true" />
        </RowAction>
      </span>
    </li>
  )
}
