import type {
  GitHubIssueTimelineItem,
  GitHubIssueTimelineTarget
} from '../../../shared/github/comments/comment-types'
import { ghExecFileAsync } from '../../git/command-runner/hosted-cli/gh-exec-file'
import type { GitHubRepositoryIdentity as GitHubApiRepository } from '../../../shared/github/repositories/repository-identity'
import type { GitHubRepoExecOptions } from '../repositories/github-api-repository'
import { githubHostExecOptions } from '../repositories/github-repository-host'
import { noteRepositoryRateLimitSpend, repositoryRateLimitGuard } from '../api/rate-limit'

const MAX_ISSUE_TIMELINE_ITEMS = 300
const GITHUB_REST_PAGE_SIZE = 100

type RestTimelineUser = {
  login?: string | null
  avatar_url?: string | null
}

type RestTimelineIssue = {
  number?: number | null
  title?: string | null
  html_url?: string | null
  repository?: {
    name?: string | null
    owner?: { login?: string | null } | null
  } | null
  pull_request?: unknown
}

export type RestTimelineEvent = {
  id?: number | string | null
  node_id?: string | null
  event?: string | null
  actor?: RestTimelineUser | null
  user?: RestTimelineUser | null
  assignee?: RestTimelineUser | null
  author?: { name?: string | null; email?: string | null; date?: string | null } | null
  created_at?: string | null
  submitted_at?: string | null
  html_url?: string | null
  source?: { issue?: RestTimelineIssue | null } | null
  closer?: RestTimelineIssue | null
  state_reason?: string | null
  label?: { name?: string | null } | null
  state?: string | null
  body?: string | null
  commit_id?: string | null
  sha?: string | null
  message?: string | null
  rename?: { from?: string | null; to?: string | null } | null
  requested_reviewer?: RestTimelineUser | null
  requested_team?: { slug?: string | null; name?: string | null } | null
  project_card?: {
    column_name?: string | null
    previous_column_name?: string | null
    project_url?: string | null
  } | null
  project?: { name?: string | null } | null
  project_column_name?: string | null
  previous_column_name?: string | null
}

function isSupportedTimelineEvent(
  eventName: string | null | undefined
): eventName is GitHubIssueTimelineItem['event'] {
  return (
    eventName === 'assigned' ||
    eventName === 'unassigned' ||
    eventName === 'mentioned' ||
    eventName === 'cross-referenced' ||
    eventName === 'closed' ||
    eventName === 'reopened' ||
    eventName === 'moved_columns_in_project' ||
    eventName === 'labeled' ||
    eventName === 'unlabeled' ||
    eventName === 'renamed' ||
    eventName === 'review_requested' ||
    eventName === 'review_request_removed' ||
    eventName === 'reviewed' ||
    eventName === 'review_dismissed' ||
    eventName === 'committed' ||
    eventName === 'merged' ||
    eventName === 'head_ref_force_pushed' ||
    eventName === 'head_ref_deleted' ||
    eventName === 'head_ref_restored' ||
    eventName === 'ready_for_review' ||
    eventName === 'convert_to_draft'
  )
}

function mapTimelineTarget(
  issue: RestTimelineIssue | null | undefined
): GitHubIssueTimelineTarget | undefined {
  if (!issue || typeof issue.number !== 'number' || !issue.html_url) {
    return undefined
  }
  const owner = issue.repository?.owner?.login
  const repo = issue.repository?.name
  return {
    type: issue.pull_request ? 'pr' : 'issue',
    number: issue.number,
    title: issue.title ?? '',
    url: issue.html_url,
    repository: owner && repo ? `${owner}/${repo}` : undefined
  }
}

function getTimelineActor(event: RestTimelineEvent): { login: string; avatarUrl: string } {
  const actor = event.actor ?? event.user
  return {
    login: actor?.login ?? 'ghost',
    avatarUrl: actor?.avatar_url ?? ''
  }
}

export function mapRestTimelineEvent(event: RestTimelineEvent): GitHubIssueTimelineItem | null {
  const eventName = event.event
  // Reviewed rows carry submitted_at instead of created_at; committed rows carry author.date.
  const createdAt = event.created_at ?? event.submitted_at ?? event.author?.date ?? null
  if (!isSupportedTimelineEvent(eventName) || !createdAt) {
    return null
  }
  const actor = getTimelineActor(event)
  if (eventName === 'committed') {
    // Committed rows have no actor object; the git author is the display identity.
    actor.login = event.author?.name ?? actor.login
    actor.avatarUrl = ''
  }
  const id = String(event.node_id ?? event.id ?? `${eventName}:${createdAt}`)
  const base = {
    id,
    event: eventName,
    actor: actor.login,
    actorAvatarUrl: actor.avatarUrl,
    createdAt
  }
  if (eventName === 'assigned' || eventName === 'unassigned') {
    return { ...base, assignee: event.assignee?.login ?? undefined }
  }
  if (eventName === 'mentioned' || eventName === 'cross-referenced') {
    return { ...base, source: mapTimelineTarget(event.source?.issue) }
  }
  if (eventName === 'closed') {
    return {
      ...base,
      stateReason: event.state_reason ?? null,
      closer: mapTimelineTarget(event.closer ?? event.source?.issue)
    }
  }
  if (eventName === 'moved_columns_in_project') {
    return {
      ...base,
      previousColumnName:
        event.previous_column_name ?? event.project_card?.previous_column_name ?? null,
      columnName: event.project_column_name ?? event.project_card?.column_name ?? null,
      projectName: event.project?.name ?? null
    }
  }
  if (eventName === 'labeled' || eventName === 'unlabeled') {
    return { ...base, labelName: event.label?.name ?? null }
  }
  if (eventName === 'renamed') {
    return {
      ...base,
      renameFrom: event.rename?.from ?? null,
      renameTo: event.rename?.to ?? null
    }
  }
  if (eventName === 'review_requested' || eventName === 'review_request_removed') {
    return {
      ...base,
      requestedReviewer:
        event.requested_reviewer?.login ??
        event.requested_team?.slug ??
        event.requested_team?.name ??
        null
    }
  }
  if (eventName === 'reviewed') {
    return {
      ...base,
      reviewState: event.state ?? null,
      hasReviewBody: Boolean(event.body?.trim()),
      commitSha: event.commit_id ?? null,
      url: event.html_url ?? null
    }
  }
  if (eventName === 'committed') {
    return {
      ...base,
      commitSha: event.sha ?? null,
      commitMessage: event.message?.split('\n')[0] ?? null,
      url: event.html_url ?? null
    }
  }
  if (eventName === 'merged') {
    return {
      ...base,
      commitSha: event.commit_id ?? null,
      url: event.html_url ?? null
    }
  }
  if (eventName === 'head_ref_force_pushed') {
    return { ...base, commitSha: event.commit_id ?? null }
  }
  return base
}

// A merge emits both closed and merged rows in the REST timeline within seconds; keep the merged one.
export function suppressMergedClosedDuplicates(
  items: GitHubIssueTimelineItem[]
): GitHubIssueTimelineItem[] {
  const mergedAtTimes = items
    .filter((item) => item.event === 'merged')
    .map((item) => new Date(item.createdAt).getTime())
  if (mergedAtTimes.length === 0) {
    return items
  }
  return items.filter((item) => {
    if (item.event !== 'closed') {
      return true
    }
    const closedAt = new Date(item.createdAt).getTime()
    return !mergedAtTimes.some(
      (mergedAt) =>
        Number.isFinite(closedAt) &&
        Number.isFinite(mergedAt) &&
        Math.abs(mergedAt - closedAt) < 10_000
    )
  })
}

function parseRestTimelineEventLines(stdout: string, strict = false): RestTimelineEvent[] {
  const events: RestTimelineEvent[] = []
  for (const line of stdout.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed) {
      continue
    }
    try {
      const parsed = JSON.parse(trimmed) as unknown
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        events.push(parsed)
      }
    } catch {
      if (strict) {
        throw new Error('GitHub timeline unavailable')
      }
      // Timeline activity is auxiliary to ordinary issue details.
    }
  }
  return events
}

export async function getIssueTimelineItems(
  repository: GitHubApiRepository,
  issueNumber: number,
  ghOptions: GitHubRepoExecOptions,
  fresh = false
): Promise<GitHubIssueTimelineItem[]> {
  try {
    const items: GitHubIssueTimelineItem[] = []
    for (let page = 1; items.length < MAX_ISSUE_TIMELINE_ITEMS; page += 1) {
      if (repositoryRateLimitGuard(repository, 'core', ghOptions).blocked) {
        if (fresh) {
          throw new Error('GitHub timeline unavailable')
        }
        return items
      }
      noteRepositoryRateLimitSpend(repository, 'core', 1, ghOptions)
      const { stdout } = await ghExecFileAsync(
        [
          'api',
          ...(fresh ? [] : ['--cache', '60s']),
          `repos/${repository.owner}/${repository.repo}/issues/${issueNumber}/timeline?per_page=${GITHUB_REST_PAGE_SIZE}&page=${page}`,
          '--jq',
          '.[] | @json'
        ],
        { ...ghOptions, ...githubHostExecOptions(repository) }
      )
      const pageEvents = parseRestTimelineEventLines(stdout, fresh)
      for (const event of pageEvents) {
        const item = mapRestTimelineEvent(event)
        if (!item) {
          continue
        }
        items.push(item)
        if (items.length === MAX_ISSUE_TIMELINE_ITEMS) {
          break
        }
      }
      if (pageEvents.length < GITHUB_REST_PAGE_SIZE) {
        break
      }
    }
    return suppressMergedClosedDuplicates(items)
  } catch (error) {
    if (fresh) {
      throw error
    }
    return []
  }
}
