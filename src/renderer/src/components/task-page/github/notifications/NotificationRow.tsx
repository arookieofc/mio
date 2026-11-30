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
  Tag
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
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
  const className = 'size-4 shrink-0 text-muted-foreground'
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
    default:
      return <Bell className={className} />
  }
}

function RowAction({
  label,
  onClick,
  children
}: {
  label: string
  onClick: (event: React.MouseEvent) => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-on-accent-inset"
          size="icon-xs"
          aria-label={label}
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
  const { subject, repository } = notification
  const reference = subject.number
    ? `${repository.fullName}#${subject.number}`
    : repository.fullName
  return (
    <div
      data-unread={notification.unread || undefined}
      className="group flex items-center gap-2 rail-page-row-gutter py-1.5 hover:bg-accent focus-within:bg-accent"
    >
      <span
        aria-hidden
        className={cn(
          'size-2 shrink-0 rounded-full',
          notification.unread ? 'bg-theme-accent' : 'bg-transparent'
        )}
      />
      <button
        type="button"
        onClick={(event) => onOpen(notification, event)}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-sm py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <SubjectIcon type={subject.type} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={cn(
              'truncate text-[13px]',
              notification.unread ? 'font-medium text-foreground' : 'text-muted-foreground'
            )}
          >
            {subject.title}
          </span>
          <span className="truncate text-xs text-muted-foreground">{reference}</span>
        </span>
        <span className="shrink-0 rounded-full border border-border/60 px-2 py-0.5 text-2xs text-muted-foreground">
          {getNotificationReasonLabel(notification.reason, t)}
        </span>
        <span className="w-20 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
          {formatRelativeTime(notification.updatedAt)}
        </span>
      </button>
      <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
        {notification.unread ? (
          <RowAction
            label={t('auto.components.TaskPage.githubNotificationsMarkRead', 'Mark as read')}
            onClick={() => onMarkRead(notification)}
          >
            <MailOpen />
          </RowAction>
        ) : null}
        <RowAction
          label={t('auto.components.TaskPage.githubNotificationsMarkDone', 'Mark as done')}
          onClick={() => onMarkDone(notification)}
        >
          <Check />
        </RowAction>
        <RowAction
          label={t('auto.components.TaskPage.githubNotificationsOpenOnGitHub', 'Open on GitHub')}
          onClick={(event) => onOpenExternal(notification, event)}
        >
          <ExternalLink />
        </RowAction>
      </span>
    </div>
  )
}
