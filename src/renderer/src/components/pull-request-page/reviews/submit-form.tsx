import React, { useId, useState, useSyncExternalStore } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import { useMountedRef } from '@/hooks/useMountedRef'
import { cn } from '@/lib/class-names'
import { isScreenSubmitShortcut } from '@/lib/keyboard/screen-submit-shortcut'
import {
  getCommentBodySubmitState,
  hasBoundedCommentBodyText
} from '@/lib/source-control/review/comments/comment-body-submit-state'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import { submitPRReviewForRepo } from '@/components/github/github-pull-request-review-submission'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import type { GitHubPRReviewEvent } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import { githubRepoIdentityKey } from '../../../../../shared/github/repositories/repository-identity-key'
import {
  getTaskSourceCacheScope,
  type TaskSourceContext
} from '../../../../../shared/work-items/task-source-context'
import type { PendingPRReviewComment } from './pending-review'

const REVIEW_EVENTS: GitHubPRReviewEvent[] = ['COMMENT', 'APPROVE', 'REQUEST_CHANGES']
const EMPTY_PENDING_COMMENTS: readonly PendingPRReviewComment[] = []

// The review popover can be closed and reopened while its submission is still in flight.
const submittingReviews = new Set<string>()
const reviewSubmissionChanges = new EventTarget()

function subscribeToReviewSubmissions(listener: () => void): () => void {
  reviewSubmissionChanges.addEventListener('change', listener)
  return () => reviewSubmissionChanges.removeEventListener('change', listener)
}

async function submitReviewWithFeedback(
  args: Parameters<typeof submitPRReviewForRepo>[0]
): Promise<boolean> {
  try {
    const result = await submitPRReviewForRepo(args)
    if (result.ok) {
      toast.success(
        translate('auto.components.PullRequestPage.reviewSubmitted', 'Review submitted')
      )
      return true
    }
    toast.error(
      codeHostErrorText(result) ??
        translate('auto.components.PullRequestPage.submitReviewFailed', 'Failed to submit review')
    )
  } catch (err) {
    toast.error(
      err instanceof Error
        ? err.message
        : translate('auto.components.PullRequestPage.submitReviewFailed', 'Failed to submit review')
    )
  }
  return false
}

async function runReviewSubmission(reviewKey: string, submit: () => Promise<void>): Promise<void> {
  if (submittingReviews.has(reviewKey)) {
    return
  }
  submittingReviews.add(reviewKey)
  reviewSubmissionChanges.dispatchEvent(new Event('change'))
  try {
    await submit()
  } finally {
    submittingReviews.delete(reviewKey)
    reviewSubmissionChanges.dispatchEvent(new Event('change'))
  }
}

export function PRReviewSubmitForm({
  className,
  repoPath,
  repoId,
  sourceContext,
  prNumber,
  prRepo,
  commitId,
  pendingComments = EMPTY_PENDING_COMMENTS,
  onRemovePending,
  onPendingSubmitted,
  onSubmitted
}: {
  className?: string
  repoPath: string
  repoId?: string | null
  sourceContext?: TaskSourceContext | null
  prNumber: number
  prRepo?: GitHubOwnerRepo | null
  commitId?: string
  pendingComments?: readonly PendingPRReviewComment[]
  onRemovePending?: (id: string) => void
  onPendingSubmitted?: (ids: readonly string[]) => void
  onSubmitted: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const idPrefix = useId()
  const mountedRef = useMountedRef()
  const [event, setEvent] = useState<GitHubPRReviewEvent>('COMMENT')
  const [body, setBody] = useState('')
  const reviewKey = JSON.stringify([
    sourceContext ? getTaskSourceCacheScope(sourceContext) : null,
    repoId || repoPath,
    prRepo ? githubRepoIdentityKey(prRepo) : null,
    prNumber
  ])
  const submitting = useSyncExternalStore(
    subscribeToReviewSubmissions,
    () => submittingReviews.has(reviewKey),
    () => false
  )
  const hasPendingComments = pendingComments.length > 0
  const summaryRequired =
    event === 'REQUEST_CHANGES' || (event === 'COMMENT' && !hasPendingComments)
  const canSubmit = !submitting && (!summaryRequired || hasBoundedCommentBodyText(body))

  const eventCopy: Record<GitHubPRReviewEvent, { label: string; description: string }> = {
    COMMENT: {
      label: t('auto.components.PullRequestPage.reviewEventComment', 'Comment'),
      description: t(
        'auto.components.PullRequestPage.reviewEventCommentDescription',
        'Submit general feedback without explicit approval.'
      )
    },
    APPROVE: {
      label: t('auto.components.PullRequestPage.reviewEventApprove', 'Approve'),
      description: t(
        'auto.components.PullRequestPage.reviewEventApproveDescription',
        'Submit feedback and approve merging these changes.'
      )
    },
    REQUEST_CHANGES: {
      label: t('auto.components.PullRequestPage.reviewEventRequestChanges', 'Request changes'),
      description: t(
        'auto.components.PullRequestPage.reviewEventRequestChangesDescription',
        'Submit feedback that must be addressed before merging.'
      )
    }
  }

  async function handleSubmit(): Promise<void> {
    if (!canSubmit) {
      return
    }
    const bodyState = getCommentBodySubmitState(body)
    if (bodyState.status === 'too-large-leading-whitespace') {
      toast.error(
        t(
          'auto.components.PullRequestPage.commentTooLarge',
          'Comment is too large to submit safely.'
        )
      )
      return
    }
    const submittedIds = pendingComments.map(({ id }) => id)
    const comments = pendingComments.map(({ path, line, side, startLine, body: commentBody }) => ({
      path,
      line,
      side,
      ...(startLine === undefined ? {} : { startLine }),
      body: commentBody
    }))
    await runReviewSubmission(reviewKey, async () => {
      const submitted = await submitReviewWithFeedback({
        repoPath,
        repoId: repoId ?? undefined,
        sourceContext,
        prNumber,
        prRepo,
        event,
        body: bodyState.status === 'ready' ? bodyState.body : '',
        ...(comments.length > 0 ? { commitId, comments } : {})
      })
      if (!submitted) {
        return
      }
      if (mountedRef.current) {
        setBody('')
        setEvent('COMMENT')
      }
      if (submittedIds.length > 0) {
        onPendingSubmitted?.(submittedIds)
      }
      onSubmitted()
    })
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-summary`}>
          {summaryRequired
            ? t(
                'auto.components.PullRequestPage.reviewSummaryRequired',
                'Review summary (required)'
              )
            : t(
                'auto.components.PullRequestPage.reviewSummaryOptional',
                'Review summary (optional)'
              )}
        </Label>
        <Textarea
          id={`${idPrefix}-summary`}
          value={body}
          onChange={(changeEvent) => setBody(changeEvent.target.value)}
          onKeyDown={(keyEvent) => {
            if (isScreenSubmitShortcut(keyEvent)) {
              keyEvent.preventDefault()
              if (!keyEvent.repeat) {
                void handleSubmit()
              }
            }
          }}
          placeholder={t(
            'auto.components.PullRequestPage.reviewBodyPlaceholder',
            'Leave a review comment…'
          )}
          rows={4}
          required={summaryRequired}
          disabled={submitting}
          className="max-h-[240px] min-h-20 resize-y"
        />
      </div>
      {hasPendingComments && (
        <div className="space-y-1.5">
          <p id={`${idPrefix}-pending-comments`} className="text-xs font-medium">
            {t('auto.components.PullRequestPage.pendingReviewComments', 'Pending comments')}
          </p>
          <ul
            aria-labelledby={`${idPrefix}-pending-comments`}
            className="scrollbar-sleek max-h-40 divide-y divide-border overflow-y-auto rounded-md border border-border"
          >
            {pendingComments.map(({ id, path, line, side, startLine, body: commentBody }) => {
              const lines =
                startLine !== undefined && startLine !== line ? `${startLine}–${line}` : line
              const location = `${path}:${lines}`
              const sideLabel =
                side === 'LEFT'
                  ? t('auto.components.PullRequestPage.reviewDiffSideLeft', 'Left')
                  : t('auto.components.PullRequestPage.reviewDiffSideRight', 'Right')
              return (
                <li key={id} className="flex items-start gap-2 px-2 py-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs wrap-anywhere text-muted-foreground">
                      <span className="font-mono">{location}</span> ({sideLabel})
                    </p>
                    <p className="text-sm wrap-anywhere whitespace-pre-wrap">{commentBody}</p>
                  </div>
                  {onRemovePending && (
                    <Button
                      type="button"
                      variant="ghost-inset"
                      size="xs"
                      disabled={submitting}
                      aria-label={t(
                        'auto.components.PullRequestPage.removePendingReviewCommentAt',
                        'Remove pending comment at {{location}} ({{side}})',
                        { location, side: sideLabel }
                      )}
                      onClick={() => onRemovePending(id)}
                    >
                      {t('auto.components.PullRequestPage.removePendingReviewComment', 'Remove')}
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <RadioGroup
        value={event}
        onValueChange={(value) => {
          const next = REVIEW_EVENTS.find((reviewEvent) => reviewEvent === value)
          if (next) {
            setEvent(next)
          }
        }}
        disabled={submitting}
        aria-label={t('auto.components.PullRequestPage.reviewEventLabel', 'Review type')}
      >
        {REVIEW_EVENTS.map((reviewEvent) => (
          <div key={reviewEvent} className="flex items-start gap-2">
            <RadioGroupItem
              id={`${idPrefix}-${reviewEvent}`}
              value={reviewEvent}
              className="mt-0.5"
            />
            <label htmlFor={`${idPrefix}-${reviewEvent}`} className="flex min-w-0 flex-col">
              <span className="text-[13px] font-medium text-foreground">
                {eventCopy[reviewEvent].label}
              </span>
              <span className="text-xs text-muted-foreground">
                {eventCopy[reviewEvent].description}
              </span>
            </label>
          </div>
        ))}
      </RadioGroup>
      <div className="flex justify-end">
        <Button type="button" size="sm" onClick={() => void handleSubmit()} disabled={!canSubmit}>
          {submitting && <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden />}
          {t('auto.components.PullRequestPage.submitReview', 'Submit review')}
        </Button>
      </div>
    </div>
  )
}
