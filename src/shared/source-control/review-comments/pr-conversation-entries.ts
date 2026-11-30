import type { GitHubIssueTimelineItem } from '../../github/comments/comment-types'
import {
  getPRCommentGroupId,
  getPRCommentGroupRoot,
  type PRCommentGroup
} from './pr-comment-groups'

export type PRConversationEntry =
  | { kind: 'comment'; id: string; createdAt: string; group: PRCommentGroup; index: number }
  | {
      kind: 'activity'
      id: string
      createdAt: string
      activity: GitHubIssueTimelineItem
      index: number
    }

export const EMPTY_TIMELINE_ITEMS: GitHubIssueTimelineItem[] = []

function getTimelineSortValue(createdAt: string): number {
  const value = new Date(createdAt).getTime()
  return Number.isFinite(value) ? value : 0
}

/** Interleave comment thread groups and timeline events in chronological order. */
export function getPRConversationEntries(
  commentGroups: readonly PRCommentGroup[],
  timelineItems: readonly GitHubIssueTimelineItem[]
): PRConversationEntry[] {
  // A commented review's body already shows as a conversation comment, so its bare status row is noise;
  // approvals and change requests keep the row for their verdict.
  const visibleTimelineItems = timelineItems.filter(
    (item) => !(item.event === 'reviewed' && item.reviewState === 'commented' && item.hasReviewBody)
  )
  return [
    ...commentGroups.map((group, index): PRConversationEntry => ({
      kind: 'comment',
      id: getPRCommentGroupId(group),
      createdAt: getPRCommentGroupRoot(group).createdAt,
      group,
      index
    })),
    ...visibleTimelineItems.map((activity, index): PRConversationEntry => ({
      kind: 'activity',
      id: `activity:${activity.id}`,
      createdAt: activity.createdAt,
      activity,
      index: commentGroups.length + index
    }))
  ].sort((a, b) => {
    const diff = getTimelineSortValue(a.createdAt) - getTimelineSortValue(b.createdAt)
    return diff === 0 ? a.index - b.index : diff
  })
}
