import type { PRConversationEntry } from '../../../../../shared/source-control/review-comments/pr-conversation-entries'
import {
  getPRCommentGroupId,
  getPRCommentGroupRoot,
  type PRCommentGroup
} from '../../../../../shared/source-control/review-comments/pr-comment-groups'

export type PRReviewCommentStatusFilter = 'all' | 'open' | 'resolved'

export type PRReviewCommentJumpEntry = {
  groupId: string
  path: string
  line: number | undefined
  status: 'open' | 'resolved'
}

export type PRReviewCommentsSummary = {
  counts: Record<PRReviewCommentStatusFilter, number>
  hasResolutionState: boolean
  jumpEntries: PRReviewCommentJumpEntry[]
}

type CommentEntry = Extract<PRConversationEntry, { kind: 'comment' }>

export function matchPRReviewCommentBodies(entries: PRConversationEntry[]): {
  bodiesByReviewId: Map<string, CommentEntry>
  attachedBodyIds: Set<string>
} {
  const bodiesByUrl = new Map<string, CommentEntry>()
  for (const entry of entries) {
    if (entry.kind === 'comment' && entry.group.kind === 'standalone' && entry.group.comment.url) {
      bodiesByUrl.set(entry.group.comment.url, entry)
    }
  }

  const bodiesByReviewId = new Map<string, CommentEntry>()
  const attachedBodyIds = new Set<string>()
  for (const entry of entries) {
    if (entry.kind !== 'activity' || entry.activity.event !== 'reviewed' || !entry.activity.url) {
      continue
    }
    const body = bodiesByUrl.get(entry.activity.url)
    if (body && Date.parse(body.createdAt) === Date.parse(entry.createdAt)) {
      bodiesByReviewId.set(entry.id, body)
      attachedBodyIds.add(body.id)
      bodiesByUrl.delete(entry.activity.url)
    }
  }
  return { bodiesByReviewId, attachedBodyIds }
}

export function getVisibleReviewThreadGroups(
  entries: readonly PRConversationEntry[]
): PRCommentGroup[] {
  const { attachedBodyIds } = matchPRReviewCommentBodies([...entries])
  return entries.flatMap((entry) => {
    if (entry.kind !== 'comment' || attachedBodyIds.has(entry.id)) {
      return []
    }
    return entry.group.kind === 'thread' ? [entry.group] : []
  })
}

function isResolved(group: PRCommentGroup): boolean {
  return getPRCommentGroupRoot(group).isResolved === true
}

export function summarizePRReviewComments(
  entries: readonly PRConversationEntry[]
): PRReviewCommentsSummary {
  const threads = getVisibleReviewThreadGroups(entries)
  let resolved = 0
  const jumpEntries: PRReviewCommentJumpEntry[] = []
  for (const group of threads) {
    const root = getPRCommentGroupRoot(group)
    const groupResolved = isResolved(group)
    if (groupResolved) {
      resolved += 1
    }
    if (root.path) {
      jumpEntries.push({
        groupId: getPRCommentGroupId(group),
        path: root.path,
        line: root.line,
        status: groupResolved ? 'resolved' : 'open'
      })
    }
  }
  jumpEntries.sort(
    (a, b) =>
      a.path.localeCompare(b.path) ||
      (a.line ?? Number.MAX_SAFE_INTEGER) - (b.line ?? Number.MAX_SAFE_INTEGER) ||
      a.groupId.localeCompare(b.groupId)
  )
  return {
    counts: { all: threads.length, open: threads.length - resolved, resolved },
    // Only confirmed thread state can drive an exact open/resolved split.
    hasResolutionState:
      threads.length > 0 &&
      threads.every((group) => typeof getPRCommentGroupRoot(group).isResolved === 'boolean'),
    jumpEntries
  }
}

export function filterPRReviewConversationEntries(
  entries: readonly PRConversationEntry[],
  filter: PRReviewCommentStatusFilter
): PRConversationEntry[] {
  if (filter === 'all') {
    return [...entries]
  }
  const wantResolved = filter === 'resolved'
  return entries.filter(
    (entry) =>
      entry.kind === 'activity' ||
      (entry.group.kind === 'thread' && isResolved(entry.group) === wantResolved)
  )
}
