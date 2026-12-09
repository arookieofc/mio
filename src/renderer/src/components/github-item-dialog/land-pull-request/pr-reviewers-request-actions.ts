import { toast } from 'sonner'
import { useAppStore } from '@/store'
import {
  runGitHubReviewerActionWorkflow,
  type GitHubReviewerActionArgs
} from '@/lib/work-items/github/github-reviewer-action-workflow'
import {
  normalizeGitHubReviewerLogins,
  parseGitHubReviewerInputLogins
} from '../../../../../shared/github/pull-requests/pr-reviewer-display'
import { translate } from '@/i18n/i18n'

type ReviewerRequestArgs = GitHubReviewerActionArgs & {
  submitting: boolean
}

export async function requestPRReviewers(
  args: ReviewerRequestArgs & {
    requestedLogins?: string[]
    reviewerInput: string
  }
): Promise<void> {
  if (args.submitting) {
    return
  }
  const logins = normalizeGitHubReviewerLogins(
    args.requestedLogins ?? parseGitHubReviewerInputLogins(args.reviewerInput),
    args.selectedReviewerLogins
  )
  if (logins.length === 0) {
    toast.error(translate('auto.components.GitHubItemDialog.94ab23a9f9', 'Enter a reviewer'))
    return
  }
  if (args.localReviewRequests.length + logins.length > 15) {
    toast.error(
      translate('auto.components.GitHubItemDialog.12e761610e', 'You can request up to 15 reviewers')
    )
    return
  }
  if (args.ownerTarget.kind !== 'environment' && !args.repoPath) {
    toast.error(
      translate(
        'auto.components.GitHubItemDialog.b4af16bf43',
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
      translate('auto.components.GitHubItemDialog.c42d942b75', 'Failed to request reviewer'),
    getSuccessMessage: () =>
      logins.length === 1
        ? translate('auto.components.GitHubItemDialog.ea985e657f', 'Reviewer requested')
        : translate('auto.components.GitHubItemDialog.c016e4bac3', 'Reviewers requested'),
    onSuccess: () => void useAppStore.getState().recordFeatureInteraction('github-tasks')
  })
}

export async function removePRReviewers(
  args: ReviewerRequestArgs & {
    reviewersToRemove: string[]
  }
): Promise<void> {
  if (args.submitting) {
    return
  }
  const selected = new Set(args.localReviewRequests.map((reviewer) => reviewer.login.toLowerCase()))
  const logins = args.reviewersToRemove
    .map((reviewer) => reviewer.trim().replace(/^@/, ''))
    .filter((reviewer) => reviewer.length > 0 && selected.has(reviewer.toLowerCase()))
  if (logins.length === 0) {
    return
  }
  if (args.ownerTarget.kind !== 'environment' && !args.repoPath) {
    toast.error(
      translate(
        'auto.components.GitHubItemDialog.b4af16bf43',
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
      translate('auto.components.GitHubItemDialog.73487fb975', 'Failed to remove reviewer'),
    getSuccessMessage: () =>
      logins.length === 1
        ? translate('auto.components.GitHubItemDialog.69515bff81', 'Reviewer removed')
        : translate('auto.components.GitHubItemDialog.2e69540652', 'Reviewers removed'),
    onSuccess: () => void useAppStore.getState().recordFeatureInteraction('github-tasks')
  })
}
