import { toast } from 'sonner'
import {
  runGitHubReviewerActionWorkflow,
  type GitHubReviewerActionArgs
} from '@/lib/work-items/github/github-reviewer-action-workflow'
import {
  normalizeGitHubReviewerLogins,
  parseGitHubReviewerInputLogins
} from '../../../../../shared/github/pull-requests/pr-reviewer-display'
import { translate } from '@/i18n/i18n'
import type { GitHubAssignableUser } from '../../../../../shared/github/pull-requests/pull-request-types'

const MAX_REQUESTED_REVIEWERS = 15

type ReviewerRequestActionsArgs = GitHubReviewerActionArgs & {
  // Why: a ref, not the render-time `submitting` value, so two clicks in one tick can't both pass the guard.
  submittingRef: { current: boolean }
  reviewerInput: string
  scheduleReviewerInputFocus: () => void
}

export function createReviewerRequestActions(args: ReviewerRequestActionsArgs): {
  handleRequestReview: (requestedLogins?: string[]) => Promise<void>
  handleRemoveReviewers: (reviewersToRemove: string[]) => Promise<void>
  requestReviewer: (reviewer: GitHubAssignableUser) => Promise<void>
} {
  const handleRequestReview = async (requestedLogins?: string[]): Promise<void> => {
    if (args.submittingRef.current) {
      return
    }
    const logins = normalizeGitHubReviewerLogins(
      requestedLogins ?? parseGitHubReviewerInputLogins(args.reviewerInput),
      args.selectedReviewerLogins
    )
    if (logins.length === 0) {
      toast.error(translate('auto.components.PullRequestPage.dace0d1a9f', 'Enter a reviewer'))
      return
    }
    if (args.localReviewRequests.length + logins.length > MAX_REQUESTED_REVIEWERS) {
      toast.error(
        translate(
          'auto.components.PullRequestPage.8f369a6b6b',
          'You can request up to 15 reviewers'
        )
      )
      return
    }
    if (args.ownerTarget.kind !== 'environment' && !args.repoPath) {
      toast.error(
        translate(
          'auto.components.PullRequestPage.1ae11c905c',
          'No repo context available for this pull request.'
        )
      )
      return
    }
    await runGitHubReviewerActionWorkflow({
      ...args,
      action: 'request',
      logins,
      getFailureMessage: () =>
        translate('auto.components.PullRequestPage.2560588245', 'Failed to request reviewer'),
      getSuccessMessage: () =>
        logins.length === 1
          ? translate('auto.components.PullRequestPage.03282ff3b9', 'Reviewer requested')
          : translate('auto.components.PullRequestPage.102d3d177f', 'Reviewers requested'),
      onError: (error) => console.error('Failed to request pull request reviewer', error)
    })
  }

  const handleRemoveReviewers = async (reviewersToRemove: string[]): Promise<void> => {
    if (args.submittingRef.current) {
      return
    }
    const selected = new Set(
      args.localReviewRequests.map((reviewer) => reviewer.login.toLowerCase())
    )
    const logins = reviewersToRemove
      .map((reviewer) => reviewer.trim().replace(/^@/, ''))
      .filter((reviewer) => reviewer.length > 0 && selected.has(reviewer.toLowerCase()))
    if (logins.length === 0) {
      return
    }
    if (args.ownerTarget.kind !== 'environment' && !args.repoPath) {
      toast.error(
        translate(
          'auto.components.PullRequestPage.1ae11c905c',
          'No repo context available for this pull request.'
        )
      )
      return
    }
    await runGitHubReviewerActionWorkflow({
      ...args,
      action: 'remove',
      logins,
      getFailureMessage: () =>
        translate('auto.components.PullRequestPage.c798fa0ec7', 'Failed to remove reviewer'),
      getSuccessMessage: () =>
        logins.length === 1
          ? translate('auto.components.PullRequestPage.2c1d93da43', 'Reviewer removed')
          : translate('auto.components.PullRequestPage.1e6d089420', 'Reviewers removed'),
      onError: (error) => console.error('Failed to remove pull request reviewer', error)
    })
  }

  const requestReviewer = async (reviewer: GitHubAssignableUser): Promise<void> => {
    await (args.selectedReviewerLogins.has(reviewer.login.toLowerCase())
      ? handleRemoveReviewers([reviewer.login])
      : handleRequestReview([reviewer.login]))
    args.scheduleReviewerInputFocus()
  }

  return { handleRequestReview, handleRemoveReviewers, requestReviewer }
}
