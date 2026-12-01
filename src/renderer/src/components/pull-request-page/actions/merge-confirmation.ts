import type { ConfirmationDialogOptions } from '@/components/dismiss/confirmation/confirmation-dialog-context'
import type { GitHubPRAutoMergeAction } from '@/components/github/github-pr-merge-state'
import {
  getPullRequestMergeConfirmationTitle,
  getPullRequestMergeMethodLabel
} from '@/components/github/pull-request-confirmation-copy'
import { translate } from '@/i18n/i18n'
import type { GitHubPRMergeMethod } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'

export function getMergeConfirmation(
  item: Pick<GitHubWorkItem, 'number' | 'baseRefName'>,
  method: GitHubPRMergeMethod
): ConfirmationDialogOptions {
  return {
    title: getPullRequestMergeConfirmationTitle(method, item.number),
    description: item.baseRefName
      ? translate(
          'auto.components.PullRequestPage.confirmMergeIntoBranch',
          'GitHub will recheck this pull request before merging into {{branch}}.',
          { branch: item.baseRefName }
        )
      : translate(
          'auto.components.PullRequestPage.confirmMerge',
          'GitHub will recheck this pull request before merging.'
        ),
    confirmLabel: getPullRequestMergeMethodLabel(method),
    ignoresOpeningGesture: 'buttons'
  }
}

export function getAutoMergeConfirmation(
  number: number,
  action: GitHubPRAutoMergeAction,
  method: GitHubPRMergeMethod | undefined,
  queueRequest: boolean
): ConfirmationDialogOptions {
  const enabled = action.kind === 'enable'
  const title = queueRequest
    ? translate(
        'auto.components.PullRequestPage.confirmQueueTitle',
        'Merge PR #{{number}} when ready?',
        { number }
      )
    : enabled
      ? translate(
          'auto.components.PullRequestPage.confirmEnableAutoMergeTitle',
          'Enable auto-merge for PR #{{number}}?',
          { number }
        )
      : translate(
          'auto.components.PullRequestPage.confirmDisableAutoMergeTitle',
          'Disable auto-merge for PR #{{number}}?',
          { number }
        )
  return {
    title,
    description: enabled
      ? action.tooltip
      : translate(
          'auto.components.PullRequestPage.confirmDisableAutoMerge',
          'GitHub will turn off auto-merge for this pull request.'
        ),
    subtitle:
      enabled && !queueRequest && method ? getPullRequestMergeMethodLabel(method) : undefined,
    confirmLabel: action.label,
    ignoresOpeningGesture: 'buttons'
  }
}
