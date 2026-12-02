/** REST `reason` values; unknown future reasons pass through unchanged. */
export type GitHubNotificationReason =
  | 'approval_requested'
  | 'assign'
  | 'author'
  | 'ci_activity'
  | 'comment'
  | 'invitation'
  | 'manual'
  | 'member_feature_requested'
  | 'mention'
  | 'review_requested'
  | 'security_advisory_credit'
  | 'security_alert'
  | 'state_change'
  | 'subscribed'
  | 'team_mention'
  | (string & {})

export type GitHubNotificationSubjectType =
  | 'PullRequest'
  | 'Issue'
  | 'Release'
  | 'Commit'
  | 'Discussion'
  | 'CheckSuite'
  | 'RepositoryVulnerabilityAlert'
  | (string & {})

export type GitHubNotificationRepository = {
  owner: string
  name: string
  fullName: string
  private: boolean
  /** Web URL; also names the host for Enterprise accounts. */
  htmlUrl: string
  ownerAvatarUrl: string | null
}

export type GitHubNotificationSubject = {
  title: string
  type: GitHubNotificationSubjectType
  /** REST API URL; null for discussions and some check suites. */
  apiUrl: string | null
  latestCommentApiUrl: string | null
  /** Best-effort web URL derived from the API URL, falling back to the repository page. */
  htmlUrl: string
  /** Issue or pull request number when the subject has one. */
  number: number | null
}

export type GitHubNotification = {
  id: string
  unread: boolean
  reason: GitHubNotificationReason
  updatedAt: string
  lastReadAt: string | null
  subject: GitHubNotificationSubject
  repository: GitHubNotificationRepository
}

export type GitHubNotificationErrorType =
  | 'auth_required'
  | 'scope_missing'
  | 'rate_limited'
  | 'network_error'
  | 'unknown'

export type GitHubNotificationError = {
  type: GitHubNotificationErrorType
  /** English copy for logs and older clients. */
  message: string
  host?: string
}

export type ListGitHubNotificationsArgs = {
  host?: string
  /** Include already-read notifications, as github.com's "All" tab does. */
  all?: boolean
  participating?: boolean
}

export type ListGitHubNotificationsResult =
  | { ok: true; notifications: GitHubNotification[]; hasMore: boolean; host: string }
  | { ok: false; error: GitHubNotificationError }

export type GitHubNotificationThreadArgs = { threadId: string; host?: string }

export type MarkAllGitHubNotificationsReadArgs = {
  host?: string
  /** ISO timestamp; GitHub marks everything updated before it read. */
  lastReadAt?: string
}

export type GitHubNotificationMutationResult =
  | { ok: true }
  | { ok: false; error: GitHubNotificationError }
