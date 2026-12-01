import type { GitHubRepositoryIdentity } from '../repositories/repository-identity'

export type GitHubReactionContent =
  | '+1'
  | '-1'
  | 'laugh'
  | 'confused'
  | 'heart'
  | 'hooray'
  | 'rocket'
  | 'eyes'

export type GitHubReaction = {
  content: GitHubReactionContent
  count: number
  viewerHasReacted?: boolean
}

export type PRComment = {
  id: number
  author: string
  authorAvatarUrl: string
  body: string
  /** Transient display sources from the same body fetch; never submit or persist these URLs. */
  bodyImageUrls?: Record<string, string>
  createdAt: string
  url: string
  reactions?: GitHubReaction[]
  /** GraphQL node ID for GitHub comments that support reaction mutations. */
  reactionSubjectId?: string
  /** File path for inline review comments (absent for top-level conversation comments). */
  path?: string
  /** Inline review thread’s GraphQL ID, used to resolve/unresolve it; absent for conversation comments. */
  threadId?: string
  /** Whether the review thread has been resolved. Only meaningful when threadId is set. */
  isResolved?: boolean
  /** True when GitHub no longer maps the thread to the current diff. */
  isOutdated?: boolean
  /** The side of GitHub's diff on which the review comment is anchored. */
  diffSide?: 'LEFT' | 'RIGHT'
  /** End line of the review annotation (1-based). */
  line?: number
  /** Start line of the review annotation range (1-based). Absent for single-line comments. */
  startLine?: number
  /** A thread root's last diff lines, ending on `line`; absent from older hosts and non-GitHub sources. */
  diffHunk?: string
  /** Provider-reported bot identity beats login heuristics (qodo/coderabbit use varied names). Absent when non-GitHub gh fallbacks cannot report it. */
  isBot?: boolean
  /** True only when the gh account that read the thread wrote it (GraphQL's flag, or its login on REST reads); absent from older hosts. */
  viewerDidAuthor?: boolean
}

export type GitHubIssueTimelineTarget = {
  type: 'issue' | 'pr'
  number: number
  title: string
  url: string
  repository?: string
}

export type GitHubIssueTimelineItem = {
  id: string
  event:
    | 'assigned'
    | 'unassigned'
    | 'mentioned'
    | 'cross-referenced'
    | 'closed'
    | 'reopened'
    | 'moved_columns_in_project'
    | 'labeled'
    | 'unlabeled'
    | 'renamed'
    | 'review_requested'
    | 'review_request_removed'
    | 'reviewed'
    | 'review_dismissed'
    | 'committed'
    | 'merged'
    | 'head_ref_force_pushed'
    | 'head_ref_deleted'
    | 'head_ref_restored'
    | 'ready_for_review'
    | 'convert_to_draft'
  actor: string
  actorAvatarUrl: string
  createdAt: string
  assignee?: string
  source?: GitHubIssueTimelineTarget
  closer?: GitHubIssueTimelineTarget
  stateReason?: string | null
  previousColumnName?: string | null
  columnName?: string | null
  projectName?: string | null
  /** Name of the label added or removed; only set for labeled/unlabeled. */
  labelName?: string | null
  /** Name or slug of the reviewer/team whose review was requested; only set for review_requested/review_request_removed. */
  requestedReviewer?: string | null
  /** Web URL of the underlying review/commit event for opening on GitHub. */
  url?: string | null
  /** GitHub review state (approved/changes_requested/commented/…) for reviewed events. */
  reviewState?: string | null
  /** True when the reviewed row carries a body that the comment list already shows. */
  hasReviewBody?: boolean
  /** First line of the commit message; only set for committed events. */
  commitMessage?: string | null
  /** Commit SHA for committed/merged/head_ref_force_pushed events. */
  commitSha?: string | null
  /** Title before the rename; only set for renamed events. */
  renameFrom?: string | null
  /** Title after the rename; only set for renamed events. */
  renameTo?: string | null
}

export type GitHubCommentResult = { ok: true; comment: PRComment } | { ok: false; error: string }

export type GitHubPRReviewCommentInput = {
  repoPath: string
  prRepo?: GitHubRepositoryIdentity | null
  prNumber: number
  commitId: string
  path: string
  line: number
  startLine?: number
  side?: 'LEFT' | 'RIGHT'
  body: string
}
