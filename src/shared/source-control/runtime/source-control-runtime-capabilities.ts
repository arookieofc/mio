import {
  GIT_HISTORY_REFS_CAPABILITY,
  GIT_GRAPH_TAB_CAPABILITY,
  GIT_COMMIT_ACTIONS_CAPABILITY,
  GIT_BLAME_CAPABILITY
} from './git-graph-capabilities'
import type { GitHubPRReviewDraftComment } from '../../github/pull-requests/pull-request-types'

export const GITHUB_COMPLETE_PR_CHECK_OBSERVATION_CAPABILITY =
  'github.complete-pr-check-observation.v1' as const
export const GITHUB_MARK_PR_READY_RUNTIME_CAPABILITY = 'github.markPRReadyForReview' as const
export const GITHUB_MARK_PR_DRAFT_RUNTIME_CAPABILITY = 'github.markPRDraft' as const
export const GITHUB_PR_COMMIT_FILES_RUNTIME_CAPABILITY = 'github.prCommitFiles' as const
export const GITHUB_ADD_PR_REVIEW_COMMENT_SIDE_RUNTIME_CAPABILITY =
  'github.addPRReviewComment.side.v1' as const
export const GITHUB_SUBMIT_PR_REVIEW_RUNTIME_CAPABILITY = 'github.submitPRReview' as const
export const GITHUB_SUBMIT_PR_REVIEW_BATCH_RUNTIME_CAPABILITY =
  'github.submitPRReview.batch.v1' as const
export const GITHUB_EXACT_WORK_ITEM_TARGET_RUNTIME_CAPABILITY =
  'github.exact-work-item-target.v1' as const
// Hosts with this capability let mobile call github.markPRReadyForReview.
export const MOBILE_GITHUB_MARK_PR_READY_RUNTIME_CAPABILITY =
  'mobile.github.markPRReadyForReview.v1' as const
// Hosts with this capability let mobile call github.markPRDraft; older hosts hide Mark as draft.
export const MOBILE_GITHUB_MARK_PR_DRAFT_RUNTIME_CAPABILITY =
  'mobile.github.markPRDraft.v1' as const
export const GITHUB_MARK_PR_READY_UPDATE_REQUIRED_MESSAGE =
  'Marking a pull request ready requires a newer Mio server. Update the server and try again.'
export const GITHUB_MARK_PR_DRAFT_UPDATE_REQUIRED_MESSAGE =
  'Converting a pull request to draft requires a newer Mio server. Update the server and try again.'
export const GITHUB_ADD_PR_REVIEW_COMMENT_SIDE_UPDATE_REQUIRED_MESSAGE =
  'Commenting on the left side of a pull request diff requires a newer Mio server. Update the server and try again.'
export const GITHUB_SUBMIT_PR_REVIEW_UPDATE_REQUIRED_MESSAGE =
  'Submitting a pull request review requires a newer Mio server. Update the server and try again.'
export const GITLAB_READY_FOR_REVIEW_RUNTIME_CAPABILITY =
  'gitlab.updateMR.readyForReview.v1' as const
export const GITLAB_READY_FOR_REVIEW_UPDATE_REQUIRED_MESSAGE =
  'Marking a merge request ready requires a newer Mio server. Update the server and try again.'
// Older servers drop `involvement` from gitlab.listMRs and would list everyone's MRs.
export const GITLAB_MR_INVOLVEMENT_RUNTIME_CAPABILITY = 'gitlab.listMRs.involvement.v1' as const
export const GITLAB_MR_INVOLVEMENT_UPDATE_REQUIRED_MESSAGE =
  'Filtering merge requests by you requires a newer Mio server. Update the server and try again.'
// Older servers ignore state/action filters on gitlab.todos and lack mark-as-done RPCs.
export const GITLAB_TODOS_MANAGEMENT_RUNTIME_CAPABILITY = 'gitlab.todos.management.v1' as const
export const GITLAB_TODOS_MANAGEMENT_UPDATE_REQUIRED_MESSAGE =
  'Managing GitLab to-dos requires a newer Mio server. Update the server and try again.'
// Still advertised so older clients send a saved Antigravity choice here, where it falls back.
export const ANTIGRAVITY_CONFIGURED_MODEL_RUNTIME_CAPABILITY =
  'git.antigravity-configured-model.v1' as const
// Older servers lack bitbucket.connect; clients refuse rather than save the credential on the wrong machine.
export const BITBUCKET_CREDENTIALS_RUNTIME_CAPABILITY = 'bitbucket.credentials.v1' as const

export const SOURCE_CONTROL_RUNTIME_CAPABILITIES = [
  GIT_HISTORY_REFS_CAPABILITY,
  GIT_GRAPH_TAB_CAPABILITY,
  GIT_COMMIT_ACTIONS_CAPABILITY,
  GIT_BLAME_CAPABILITY,
  GITHUB_COMPLETE_PR_CHECK_OBSERVATION_CAPABILITY,
  GITHUB_PR_COMMIT_FILES_RUNTIME_CAPABILITY,
  GITHUB_EXACT_WORK_ITEM_TARGET_RUNTIME_CAPABILITY,
  ANTIGRAVITY_CONFIGURED_MODEL_RUNTIME_CAPABILITY,
  GITHUB_MARK_PR_READY_RUNTIME_CAPABILITY,
  GITHUB_MARK_PR_DRAFT_RUNTIME_CAPABILITY,
  GITHUB_ADD_PR_REVIEW_COMMENT_SIDE_RUNTIME_CAPABILITY,
  GITHUB_SUBMIT_PR_REVIEW_RUNTIME_CAPABILITY,
  GITHUB_SUBMIT_PR_REVIEW_BATCH_RUNTIME_CAPABILITY,
  MOBILE_GITHUB_MARK_PR_READY_RUNTIME_CAPABILITY,
  MOBILE_GITHUB_MARK_PR_DRAFT_RUNTIME_CAPABILITY,
  GITLAB_READY_FOR_REVIEW_RUNTIME_CAPABILITY,
  GITLAB_MR_INVOLVEMENT_RUNTIME_CAPABILITY,
  GITLAB_TODOS_MANAGEMENT_RUNTIME_CAPABILITY,
  BITBUCKET_CREDENTIALS_RUNTIME_CAPABILITY
] as const

export function getGitHubSubmitPRReviewRuntimeCapability(args: {
  commitId?: string
  comments?: readonly GitHubPRReviewDraftComment[]
}) {
  return args.commitId !== undefined || args.comments !== undefined
    ? GITHUB_SUBMIT_PR_REVIEW_BATCH_RUNTIME_CAPABILITY
    : GITHUB_SUBMIT_PR_REVIEW_RUNTIME_CAPABILITY
}
