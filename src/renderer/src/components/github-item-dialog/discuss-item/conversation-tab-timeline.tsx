import React from 'react'
import {
  Check,
  CheckCircle2,
  CircleDot,
  CircleX,
  Eye,
  GitCommit,
  GitMerge,
  GitPullRequest,
  Link2,
  MessageSquareWarning,
  MoveRight,
  Pencil,
  Tag,
  UserCheck,
  UserMinus,
  UserPlus,
  UserX
} from 'lucide-react'
import { GitHubUserAvatar } from '@/components/github/github-user-avatar'
import { Button } from '@/components/ui/button'
import type {
  GitHubIssueTimelineItem,
  GitHubIssueTimelineTarget
} from '../../../../../shared/github/comments/comment-types'
import { Trans } from 'react-i18next'
import { i18n, translate } from '@/i18n/i18n'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { getTimelineTargetLabel } from './issue-conversation-entries'
import {
  openAppHttpLink,
  openAppHttpLinkFromAnchor
} from '@/lib/browser/navigation/app-http-link-open'
import { cn } from '@/lib/class-names'
import { TextTooltip } from '@/components/ui/tooltip'

const EVENT_DATE_FORMAT: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
const EVENT_DATE_TIME_FORMAT: Intl.DateTimeFormatOptions = {
  dateStyle: 'medium',
  timeStyle: 'short'
}

function renderTimelineTarget(
  target: GitHubIssueTimelineTarget | undefined,
  t?: Translate
): React.JSX.Element | null {
  if (!target) {
    return null
  }
  const label = getTimelineTargetLabel(target, t)
  return (
    <Button
      key={target.url}
      type="button"
      variant="link-underlined"
      size="inlineInherit"
      className="inline whitespace-normal"
      onClick={(event) => openAppHttpLink(target.url, { event })}
    >
      {label}
    </Button>
  )
}

function getMovedTimelineTemplate(
  activity: GitHubIssueTimelineItem,
  t: Translate = translate
): string {
  const hasFrom = Boolean(activity.previousColumnName)
  const hasTo = Boolean(activity.columnName)
  const hasProject = Boolean(activity.projectName)
  if (hasFrom && hasTo) {
    return hasProject
      ? t(
          'auto.components.GitHubItemDialog.timeline.movedFromToInProject',
          '<actor/> moved this from <from/> to <to/> in <project/>'
        )
      : t(
          'auto.components.GitHubItemDialog.timeline.movedFromTo',
          '<actor/> moved this from <from/> to <to/>'
        )
  }
  if (hasTo) {
    return hasProject
      ? t(
          'auto.components.GitHubItemDialog.timeline.movedToInProject',
          '<actor/> moved this to <to/> in <project/>'
        )
      : t('auto.components.GitHubItemDialog.timeline.movedTo', '<actor/> moved this to <to/>')
  }
  if (hasFrom) {
    return hasProject
      ? t(
          'auto.components.GitHubItemDialog.timeline.movedFromInProject',
          '<actor/> moved this from <from/> in <project/>'
        )
      : t('auto.components.GitHubItemDialog.timeline.movedFrom', '<actor/> moved this from <from/>')
  }
  return hasProject
    ? t(
        'auto.components.GitHubItemDialog.timeline.movedInProject',
        '<actor/> moved this in <project/>'
      )
    : t('auto.components.GitHubItemDialog.timeline.movedThis', '<actor/> moved this')
}

function getClosedTimelineTemplate(
  activity: GitHubIssueTimelineItem,
  t: Translate = translate
): string {
  const hasCloser = Boolean(activity.closer)
  if (activity.stateReason === 'completed') {
    return hasCloser
      ? t(
          'auto.components.GitHubItemDialog.timeline.closedCompletedIn',
          '<actor/> closed this as completed in <target/>'
        )
      : t(
          'auto.components.GitHubItemDialog.timeline.closedCompleted',
          '<actor/> closed this as completed'
        )
  }
  if (activity.stateReason === 'not_planned') {
    return hasCloser
      ? t(
          'auto.components.GitHubItemDialog.timeline.closedNotPlannedIn',
          '<actor/> closed this as not planned in <target/>'
        )
      : t(
          'auto.components.GitHubItemDialog.timeline.closedNotPlanned',
          '<actor/> closed this as not planned'
        )
  }
  return hasCloser
    ? t('auto.components.GitHubItemDialog.timeline.closedIn', '<actor/> closed this in <target/>')
    : t('auto.components.GitHubItemDialog.timeline.closedThis', '<actor/> closed this')
}

function getTimelineActivityTemplate(
  activity: GitHubIssueTimelineItem,
  t: Translate = translate
): string {
  switch (activity.event) {
    case 'assigned':
      return t(
        'auto.components.GitHubItemDialog.timeline.assignedUser',
        '<actor/> assigned <assignee/>'
      )
    case 'unassigned':
      return t(
        'auto.components.GitHubItemDialog.timeline.unassignedUser',
        '<actor/> unassigned <assignee/>'
      )
    case 'mentioned':
    case 'cross-referenced':
      return activity.source
        ? t(
            'auto.components.GitHubItemDialog.timeline.mentionedIn',
            '<actor/> mentioned this in <target/>'
          )
        : t('auto.components.GitHubItemDialog.timeline.mentionedThis', '<actor/> mentioned this')
    case 'closed':
      return getClosedTimelineTemplate(activity, t)
    case 'reopened':
      return t('auto.components.GitHubItemDialog.timeline.reopenedThis', '<actor/> reopened this')
    case 'moved_columns_in_project':
      return getMovedTimelineTemplate(activity, t)
    case 'labeled':
      return t(
        'auto.components.GitHubItemDialog.timeline.labeledThis',
        '<actor/> added the <label/> label'
      )
    case 'unlabeled':
      return t(
        'auto.components.GitHubItemDialog.timeline.unlabeledThis',
        '<actor/> removed the <label/> label'
      )
    case 'renamed':
      return activity.renameFrom && activity.renameTo
        ? t(
            'auto.components.GitHubItemDialog.timeline.renamedFromTo',
            '<actor/> changed the title from <before/> to <after/>'
          )
        : t('auto.components.GitHubItemDialog.timeline.renamedThis', '<actor/> changed the title')
    case 'review_requested':
      return t(
        'auto.components.GitHubItemDialog.timeline.reviewRequestedFrom',
        '<actor/> requested review from <reviewer/>'
      )
    case 'review_request_removed':
      return t(
        'auto.components.GitHubItemDialog.timeline.reviewRequestRemoved',
        '<actor/> removed review request for <reviewer/>'
      )
    case 'reviewed':
      if (activity.reviewState === 'approved') {
        return t(
          'auto.components.GitHubItemDialog.timeline.reviewApproved',
          '<actor/> approved these changes'
        )
      }
      if (activity.reviewState === 'changes_requested') {
        return t(
          'auto.components.GitHubItemDialog.timeline.reviewChangesRequested',
          '<actor/> requested changes'
        )
      }
      return t('auto.components.GitHubItemDialog.timeline.reviewedThis', '<actor/> reviewed')
    case 'review_dismissed':
      return t(
        'auto.components.GitHubItemDialog.timeline.reviewDismissed',
        '<actor/> dismissed a review'
      )
    case 'committed':
      return activity.commitSha
        ? t(
            'auto.components.GitHubItemDialog.timeline.committedSha',
            '<actor/> added commit <commit/>'
          )
        : t('auto.components.GitHubItemDialog.timeline.committedThis', '<actor/> added a commit')
    case 'merged':
      return t(
        'auto.components.GitHubItemDialog.timeline.mergedThis',
        '<actor/> merged this pull request'
      )
    case 'head_ref_force_pushed':
      return t(
        'auto.components.GitHubItemDialog.timeline.forcePushed',
        '<actor/> force-pushed new commits'
      )
    case 'head_ref_deleted':
      return t(
        'auto.components.GitHubItemDialog.timeline.headRefDeleted',
        '<actor/> deleted the head branch'
      )
    case 'head_ref_restored':
      return t(
        'auto.components.GitHubItemDialog.timeline.headRefRestored',
        '<actor/> restored the head branch'
      )
    case 'ready_for_review':
      return t(
        'auto.components.GitHubItemDialog.timeline.readyForReview',
        '<actor/> marked this pull request as ready for review'
      )
    case 'convert_to_draft':
      return t(
        'auto.components.GitHubItemDialog.timeline.convertToDraft',
        '<actor/> converted this pull request to draft'
      )
  }
}

function renderTimelineActivityMessage(
  activity: GitHubIssueTimelineItem,
  t: Translate = translate
): React.ReactNode {
  const emphasis = 'font-medium text-foreground'
  const shortSha = activity.commitSha ? activity.commitSha.slice(0, 7) : undefined
  return (
    <Trans
      i18n={i18n}
      defaults={getTimelineActivityTemplate(activity, t)}
      components={{
        actor: <span className={emphasis}>{activity.actor}</span>,
        assignee: (
          <span className={emphasis}>
            {activity.assignee ?? t('auto.components.GitHubItemDialog.timeline.someone', 'someone')}
          </span>
        ),
        reviewer: (
          <span className={emphasis}>
            {activity.requestedReviewer ??
              t('auto.components.GitHubItemDialog.timeline.someone', 'someone')}
          </span>
        ),
        label: <span className={emphasis}>{activity.labelName}</span>,
        commit: <code className="font-mono text-xs text-foreground">{shortSha}</code>,
        before: <span className={emphasis}>{activity.renameFrom}</span>,
        after: <span className={emphasis}>{activity.renameTo}</span>,
        target: renderTimelineTarget(
          activity.event === 'closed' ? activity.closer : activity.source,
          t
        ) ?? <span />,
        from: <span className={emphasis}>{activity.previousColumnName}</span>,
        to: <span className={emphasis}>{activity.columnName}</span>,
        project: <span className={emphasis}>{activity.projectName}</span>
      }}
    />
  )
}

const TIMELINE_ACTIVITY_ICONS: Record<GitHubIssueTimelineItem['event'], typeof UserPlus> = {
  assigned: UserPlus,
  unassigned: UserMinus,
  closed: CheckCircle2,
  reopened: CircleDot,
  moved_columns_in_project: MoveRight,
  mentioned: Link2,
  'cross-referenced': Link2,
  labeled: Tag,
  unlabeled: Tag,
  renamed: Pencil,
  review_requested: UserCheck,
  review_request_removed: UserX,
  reviewed: Eye,
  review_dismissed: CircleX,
  committed: GitCommit,
  merged: GitMerge,
  head_ref_force_pushed: GitPullRequest,
  head_ref_deleted: GitPullRequest,
  head_ref_restored: GitPullRequest,
  ready_for_review: GitPullRequest,
  convert_to_draft: GitPullRequest
}

function getTimelineActivityMarker(activity: GitHubIssueTimelineItem) {
  if (activity.event === 'reviewed' && activity.reviewState === 'approved') {
    return { Icon: Check, tone: 'text-status-success' }
  }
  if (activity.event === 'reviewed' && activity.reviewState === 'changes_requested') {
    return { Icon: MessageSquareWarning, tone: 'text-status-warning-foreground' }
  }
  return { Icon: TIMELINE_ACTIVITY_ICONS[activity.event], tone: 'text-muted-foreground' }
}

function renderTimelineTimestamp(
  activity: GitHubIssueTimelineItem,
  intlLocale?: string
): React.JSX.Element | null {
  const date = new Date(activity.createdAt)
  if (!Number.isFinite(date.getTime())) {
    return null
  }
  const time = (
    <TextTooltip text={uiDateTimeFormat(EVENT_DATE_TIME_FORMAT, intlLocale).format(date)}>
      <time dateTime={activity.createdAt}>
        {uiDateTimeFormat(EVENT_DATE_FORMAT, intlLocale).format(date)}
      </time>
    </TextTooltip>
  )
  const url = activity.url?.trim()
  return (
    <span className="text-xs whitespace-nowrap text-muted-foreground">
      <span aria-hidden="true"> · </span>
      {url && /^https?:\/\//i.test(url) ? (
        <Button asChild variant="link-muted" size="inlineText" className="inline">
          <a href={url} target="_blank" rel="noreferrer" onClick={openAppHttpLinkFromAnchor}>
            {time}
          </a>
        </Button>
      ) : (
        time
      )}
    </span>
  )
}

export function ConversationTabTimelineActivity({
  activity
}: {
  activity: GitHubIssueTimelineItem
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const { Icon, tone } = getTimelineActivityMarker(activity)
  return (
    <div className="flex min-w-0 items-start gap-3 text-sm leading-5 text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn(
          'relative flex size-6 shrink-0 items-center justify-center rounded-full border border-border bg-muted',
          tone
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="flex min-w-0 items-start gap-2 py-0.5">
        {activity.actorAvatarUrl && (
          <GitHubUserAvatar
            login={activity.actor}
            avatarUrl={activity.actorAvatarUrl}
            className="size-5"
          />
        )}
        <div className="min-w-0 wrap-anywhere">
          {renderTimelineActivityMessage(activity, t)}
          {renderTimelineTimestamp(activity, intlLocale)}
          {activity.event === 'committed' && activity.commitMessage && (
            <div className="text-xs">{activity.commitMessage}</div>
          )}
        </div>
      </div>
    </div>
  )
}
