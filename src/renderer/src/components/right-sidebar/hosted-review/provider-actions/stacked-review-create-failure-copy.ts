import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import {
  STACKED_REVIEW_FAILURE_COPY as EN,
  type StackedReviewFailureReason
} from '../../../../../../shared/source-control/hosted-review/stacked-hosted-review-failure-copy'

// undefined = the branch name the sentence needs is missing; callers fall back to `error`.
export function stackedFailureMessage(
  reason: StackedReviewFailureReason,
  base: string | undefined,
  head: string | undefined,
  t: Translate = translate
): string | undefined {
  const key = reason.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase())
  if (reason === 'stack_parent_without_review' || reason === 'stack_parent_ambiguous') {
    return base
      ? t(`sourceControl.createReviewFailure.stacked.${key}`, EN[reason], { base })
      : undefined
  }
  if (reason === 'stack_head_ambiguous') {
    return head
      ? t(`sourceControl.createReviewFailure.stacked.${key}`, EN[reason], { head })
      : undefined
  }
  return t(`sourceControl.createReviewFailure.stacked.${key}`, EN[reason])
}
