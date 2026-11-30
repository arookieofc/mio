import React, { useCallback, useId, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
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
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'

const REVIEW_EVENTS: GitHubPRReviewEvent[] = ['COMMENT', 'APPROVE', 'REQUEST_CHANGES']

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

export function PRReviewSubmitForm({
  className,
  repoPath,
  repoId,
  sourceContext,
  prNumber,
  prRepo,
  onSubmitted
}: {
  className?: string
  repoPath: string
  repoId?: string | null
  sourceContext?: TaskSourceContext | null
  prNumber: number
  prRepo?: GitHubOwnerRepo | null
  onSubmitted: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const idPrefix = useId()
  const mountedRef = useMountedRef()
  const [event, setEvent] = useState<GitHubPRReviewEvent>('COMMENT')
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const canSubmit = !submitting && (event === 'APPROVE' || hasBoundedCommentBodyText(body))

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

  const handleSubmit = useCallback(async () => {
    if (!canSubmit) {
      return
    }
    const bodyState = getCommentBodySubmitState(body)
    if (bodyState.status === 'too-large-leading-whitespace') {
      toast.error(
        translate(
          'auto.components.PullRequestPage.commentTooLarge',
          'Comment is too large to submit safely.'
        )
      )
      return
    }
    setSubmitting(true)
    const submitted = await submitReviewWithFeedback({
      repoPath,
      repoId: repoId ?? undefined,
      sourceContext,
      prNumber,
      prRepo,
      event,
      body: bodyState.status === 'ready' ? bodyState.body : ''
    })
    if (submitted) {
      if (mountedRef.current) {
        setBody('')
        setEvent('COMMENT')
      }
      onSubmitted()
    }
    if (mountedRef.current) {
      setSubmitting(false)
    }
  }, [
    body,
    canSubmit,
    event,
    mountedRef,
    onSubmitted,
    prNumber,
    prRepo,
    repoId,
    repoPath,
    sourceContext
  ])

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <Textarea
        value={body}
        onChange={(changeEvent) => setBody(changeEvent.target.value)}
        onKeyDown={(keyEvent) => {
          if (isScreenSubmitShortcut(keyEvent)) {
            keyEvent.preventDefault()
            void handleSubmit()
          }
        }}
        placeholder={t(
          'auto.components.PullRequestPage.reviewBodyPlaceholder',
          'Leave a review comment…'
        )}
        rows={4}
        disabled={submitting}
        className="max-h-[240px] min-h-20 resize-y"
      />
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
          {submitting && <LoaderCircle className="size-3.5 animate-spin" />}
          {t('auto.components.PullRequestPage.submitReview', 'Submit review')}
        </Button>
      </div>
    </div>
  )
}
