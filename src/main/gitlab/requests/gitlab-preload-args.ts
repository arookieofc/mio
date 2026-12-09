import type {
  GitLabTodoAction,
  GitLabTodoState,
  MRListState
} from '../../../shared/gitlab/gitlab-types'

const GITLAB_TODO_ACTIONS: readonly GitLabTodoAction[] = [
  'assigned',
  'mentioned',
  'build_failed',
  'marked',
  'approval_required',
  'unmergeable',
  'directly_addressed',
  'merge_train_removed',
  'review_requested'
]

export type GitLabIssueListState = 'opened' | 'closed' | 'all'

export function normalizeGitLabPositiveInteger(
  value: unknown,
  fallback: number,
  max: number
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback
  }
  return Math.min(Math.max(1, Math.trunc(value)), max)
}

export function normalizeGitLabMRListState(value: unknown): MRListState {
  return value === 'merged' || value === 'closed' || value === 'all' ? value : 'opened'
}

export function normalizeGitLabIssueListState(value: unknown): GitLabIssueListState {
  return value === 'closed' || value === 'all' ? value : 'opened'
}

// RPC/SSH callers bypass renderer limits; bound search bytes at this boundary too.

export function normalizeGitLabIssueAssignee(value: unknown): '@me' | undefined {
  // Accept only the renderer-supported assignment filter, not arbitrary CLI flags.
  return value === '@me' ? '@me' : undefined
}

export function normalizeGitLabTodoState(value: unknown): GitLabTodoState {
  return value === 'done' ? 'done' : 'pending'
}

export function normalizeGitLabTodoAction(value: unknown): GitLabTodoAction | undefined {
  return GITLAB_TODO_ACTIONS.find((action) => action === value)
}

export function normalizeGitLabTodoId(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null
}

export function normalizeGitLabIssueListArgs(args: {
  state?: unknown
  assignee?: unknown
  limit?: unknown
  page?: unknown
}): {
  state: GitLabIssueListState
  assignee: '@me' | undefined
  limit: number
  page: number
} {
  return {
    state: normalizeGitLabIssueListState(args.state),
    assignee: normalizeGitLabIssueAssignee(args.assignee),
    limit: normalizeGitLabPositiveInteger(args.limit, 20, 100),
    // GitLab pages are 1-based; the renderer translates its 0-based UI index.
    page: normalizeGitLabPositiveInteger(args.page, 1, 10_000)
  }
}
