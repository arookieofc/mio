import React from 'react'
import {
  Check,
  CircleAlert,
  CircleHelp,
  Clock3,
  Hourglass,
  MessageSquare,
  Minus,
  RefreshCw,
  X
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { TextTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { GitHubUserAvatar } from '@/components/github/github-user-avatar'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { GitHubPRReviewerRow } from '../../../../../shared/github/pull-requests/pr-reviewer-display'

function getReviewStatus(stateLabel: string, t: Translate) {
  switch (stateLabel) {
    case 'Requested':
      return {
        label: t('auto.components.PullRequestPage.reviewerStatusRequested', 'Review requested'),
        Icon: Clock3,
        color: 'text-status-warning-foreground',
        reviewed: false
      }
    case 'Approved':
      return {
        label: t('auto.components.PullRequestPage.reviewerStatusApproved', 'Approved'),
        Icon: Check,
        color: 'text-status-success',
        reviewed: true
      }
    case 'Changes requested':
      return {
        label: t(
          'auto.components.PullRequestPage.reviewerStatusChangesRequested',
          'Changes requested'
        ),
        Icon: CircleAlert,
        color: 'text-destructive',
        reviewed: true
      }
    case 'Commented':
      return {
        label: t('auto.components.PullRequestPage.reviewerStatusCommented', 'Commented'),
        Icon: MessageSquare,
        reviewed: true
      }
    case 'Dismissed':
      return {
        label: t('auto.components.PullRequestPage.reviewerStatusDismissed', 'Dismissed'),
        Icon: Minus,
        reviewed: true
      }
    case 'Pending':
      return {
        label: t('auto.components.PullRequestPage.reviewerStatusPending', 'Pending'),
        Icon: Hourglass,
        reviewed: false
      }
    default:
      return {
        label: t(
          'auto.components.PullRequestPage.reviewerStatusUnavailable',
          'Review status unavailable'
        ),
        Icon: CircleHelp,
        reviewed: false
      }
  }
}

export function ReviewerRequestedList({
  reviewers,
  loading,
  hasReviewerMetadata,
  authorLogin,
  submitting,
  canRequestReview,
  canReRequestReview,
  onRemove,
  onRequestAgain
}: {
  reviewers: readonly GitHubPRReviewerRow[]
  loading: boolean
  hasReviewerMetadata: boolean
  authorLogin: string | null
  submitting: boolean
  canRequestReview: boolean
  canReRequestReview: boolean
  onRemove: (login: string) => void
  onRequestAgain: (login: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  if (reviewers.length === 0) {
    const pending = loading && !hasReviewerMetadata
    return (
      <div
        role={pending ? 'status' : undefined}
        className="flex items-center gap-2 py-1 text-xs text-muted-foreground"
      >
        {pending ? (
          <>
            <LoadingSpinner className="size-3.5" />
            {t('auto.components.PullRequestPage.acbd110867', 'Loading reviewers')}
          </>
        ) : hasReviewerMetadata ? (
          t('auto.components.PullRequestPage.noReviewers', 'No reviewers')
        ) : (
          t('auto.components.PullRequestPage.reviewersUnavailable', 'Reviewer details unavailable')
        )}
      </div>
    )
  }

  return (
    <ul role="list" className="flex flex-col gap-1">
      {reviewers.map((reviewer) => {
        const login = reviewer.login.toLowerCase()
        const { label, Icon, color, reviewed } = getReviewStatus(reviewer.stateLabel, t)
        const canRemove = canRequestReview && reviewer.stateLabel === 'Requested'
        const canRequestAgain = canReRequestReview && reviewed && login !== authorLogin
        const ActionIcon = canRemove ? X : RefreshCw
        return (
          <li
            key={login}
            className="flex min-h-7 min-w-0 items-center gap-2 pointer-coarse:min-h-10"
          >
            <GitHubUserAvatar
              login={reviewer.login}
              name={reviewer.name}
              avatarUrl={reviewer.avatarUrl}
              className="size-5"
            />
            <TextTooltip text={reviewer.name ?? undefined}>
              <span className="min-w-0 flex-1 wrap-anywhere text-xs font-medium text-foreground">
                {reviewer.login}
              </span>
            </TextTooltip>
            <span className="flex max-w-1/2 items-center gap-1.5 text-2xs leading-tight text-muted-foreground">
              <Icon aria-hidden="true" className={cn('size-3.5 shrink-0', color)} />
              <span className="min-w-0 wrap-anywhere">{label}</span>
            </span>
            {canRequestReview ? (
              <div className="w-6 shrink-0 pointer-coarse:w-10">
                {canRemove || canRequestAgain ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost-muted"
                        size="icon-xs"
                        className="pointer-coarse:size-10"
                        aria-disabled={submitting || undefined}
                        aria-label={
                          canRemove
                            ? t(
                                'auto.components.PullRequestPage.ae9a38fd4a',
                                'Remove reviewer {{value0}}',
                                { value0: reviewer.login }
                              )
                            : t(
                                'auto.components.PullRequestPage.requestReviewAgainFrom',
                                'Re-request review from {{value0}}',
                                { value0: reviewer.login }
                              )
                        }
                        onClick={() => {
                          if (!submitting) {
                            const action = canRemove ? onRemove : onRequestAgain
                            action(reviewer.login)
                          }
                        }}
                      >
                        <ActionIcon aria-hidden="true" className="size-3.5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {canRemove
                        ? t('auto.components.PullRequestPage.7f964a365a', 'Remove reviewer')
                        : t(
                            'auto.components.PullRequestPage.requestReviewAgain',
                            'Re-request review'
                          )}
                    </TooltipContent>
                  </Tooltip>
                ) : null}
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
