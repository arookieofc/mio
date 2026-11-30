import type {
  GitHubNotification,
  GitHubNotificationRepository
} from '../../../../shared/github/notifications/notification-types'

export type RawGitHubNotification = {
  id?: string | number
  unread?: boolean
  reason?: string
  updated_at?: string
  last_read_at?: string | null
  subject?: {
    title?: string
    url?: string | null
    latest_comment_url?: string | null
    type?: string
  } | null
  repository?: {
    name?: string
    full_name?: string
    private?: boolean
    html_url?: string
    owner?: { login?: string; avatar_url?: string | null } | null
  } | null
}

const SUBJECT_PATH = /\/repos\/[^/]+\/[^/]+\/(pulls|issues|commits|releases|discussions)\/([^/?#]+)/

function safeWebUrl(value: string | undefined): string | null {
  const parsed = value ? URL.parse(value) : null
  return parsed && (parsed.protocol === 'https:' || parsed.protocol === 'http:')
    ? parsed.href.replace(/\/$/, '')
    : null
}

function subjectWebTarget(
  apiUrl: string | null,
  repoUrl: string,
  type: string
): { htmlUrl: string; number: number | null } {
  const match = apiUrl ? SUBJECT_PATH.exec(apiUrl) : null
  if (!match) {
    return { htmlUrl: type === 'Discussion' ? `${repoUrl}/discussions` : repoUrl, number: null }
  }
  const [, kind, ref] = match
  const numeric = /^\d+$/.test(ref) ? Number(ref) : null
  switch (kind) {
    case 'pulls':
      return { htmlUrl: `${repoUrl}/pull/${ref}`, number: numeric }
    case 'issues':
      return { htmlUrl: `${repoUrl}/issues/${ref}`, number: numeric }
    case 'discussions':
      return { htmlUrl: `${repoUrl}/discussions/${ref}`, number: numeric }
    case 'commits':
      return { htmlUrl: `${repoUrl}/commit/${ref}`, number: null }
    default:
      // Release API URLs carry a numeric id, not the tag the web URL needs.
      return { htmlUrl: `${repoUrl}/releases`, number: null }
  }
}

export function mapGitHubNotification(
  raw: RawGitHubNotification,
  host: string
): GitHubNotification | null {
  const id = raw.id === undefined || raw.id === null ? '' : String(raw.id)
  const fullName = raw.repository?.full_name ?? ''
  const [ownerFromName, nameFromFullName] = fullName.split('/')
  const owner = raw.repository?.owner?.login ?? ownerFromName ?? ''
  const name = raw.repository?.name ?? nameFromFullName ?? ''
  if (!id || !owner || !name) {
    return null
  }
  const repoUrl = safeWebUrl(raw.repository?.html_url) ?? `https://${host}/${owner}/${name}`
  const repository: GitHubNotificationRepository = {
    owner,
    name,
    fullName: `${owner}/${name}`,
    private: raw.repository?.private === true,
    htmlUrl: repoUrl,
    ownerAvatarUrl: raw.repository?.owner?.avatar_url ?? null
  }
  const type = raw.subject?.type ?? 'Unknown'
  const apiUrl = raw.subject?.url ?? null
  const target = subjectWebTarget(apiUrl, repoUrl, type)
  return {
    id,
    unread: raw.unread === true,
    reason: raw.reason ?? 'subscribed',
    updatedAt: raw.updated_at ?? '',
    lastReadAt: raw.last_read_at ?? null,
    subject: {
      title: raw.subject?.title ?? '',
      type,
      apiUrl,
      latestCommentApiUrl: raw.subject?.latest_comment_url ?? null,
      htmlUrl: target.htmlUrl,
      number: target.number
    },
    repository
  }
}
