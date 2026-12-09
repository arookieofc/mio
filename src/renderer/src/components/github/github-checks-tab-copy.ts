import { translate } from '@/i18n/i18n'
import type { GitHubChecksTabCopy } from './use-github-checks-tab'

export const GITHUB_ITEM_DIALOG_CHECKS_COPY: GitHubChecksTabCopy = {
  refresh: {
    missingRepository: () =>
      translate(
        'auto.components.GitHubItemDialog.e7007aa1d8',
        'Unable to refresh checks without a repository path.'
      ),
    failed: () =>
      translate('auto.components.GitHubItemDialog.0bbdc673c1', 'Failed to refresh checks')
  },
  rerun: {
    requested: (count) =>
      count === 1
        ? translate('auto.components.GitHubItemDialog.ddafe851e1', 'Check rerun requested')
        : translate('auto.components.GitHubItemDialog.e463ec935f', 'Check reruns requested'),
    failed: () => translate('auto.components.GitHubItemDialog.9e7c221b8d', 'Failed to rerun checks')
  },
  details: {
    unavailable: () =>
      translate(
        'auto.components.GitHubItemDialog.e15a8b77ef',
        'No inline details are available for this check.'
      ),
    failed: () =>
      translate('auto.components.GitHubItemDialog.e45324fbed', 'Failed to load check details.')
  }
}

export const PULL_REQUEST_PAGE_CHECKS_COPY: GitHubChecksTabCopy = {
  refresh: {
    missingRepository: () =>
      translate(
        'auto.components.PullRequestPage.c057f2fcb0',
        'Unable to refresh checks without a repository path.'
      ),
    failed: () =>
      translate('auto.components.PullRequestPage.246b2c6456', 'Failed to refresh checks')
  },
  rerun: {
    requested: (count) =>
      count === 1
        ? translate('auto.components.PullRequestPage.5963a6a852', 'Check rerun requested')
        : translate('auto.components.PullRequestPage.18f2af42ac', 'Check reruns requested'),
    failed: () => translate('auto.components.PullRequestPage.788a782bb0', 'Failed to rerun checks')
  },
  details: {
    unavailable: () =>
      translate(
        'auto.components.PullRequestPage.6b1d5ee3e4',
        'No inline details are available for this check.'
      ),
    failed: () =>
      translate('auto.components.PullRequestPage.e04c027d98', 'Failed to load check details.')
  }
}
