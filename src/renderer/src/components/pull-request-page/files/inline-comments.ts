import type { DecoratedDiffComment } from '@/components/diff-comments/decorated-diff-comment'
import { formatRelativeTime } from '@/components/github/work-item-state-presentation'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import { getPRInlineCommentPlacement } from '../../../../../shared/github/comments/pr-inline-comment-placement'
import type { PendingPRReviewComment } from '../reviews/pending-review'

export function buildInlineReviewComments(
  comments: readonly PRComment[],
  repoId: string,
  prNumber: number,
  intlLocale?: string
): DecoratedDiffComment[] {
  return comments.flatMap((comment): DecoratedDiffComment[] => {
    const placement = getPRInlineCommentPlacement(comment)
    if (!placement) {
      return []
    }
    const createdAtMs = new Date(comment.createdAt).getTime()
    return [
      {
        id: `github-pr-comment:${comment.id}`,
        worktreeId: `github-pr:${repoId}:${prNumber}`,
        filePath: placement.path,
        source: 'diff',
        startLine: placement.startLine,
        lineNumber: placement.line,
        body: comment.body,
        createdAt: Number.isFinite(createdAtMs) ? createdAtMs : Date.now(),
        side: comment.diffSide === 'LEFT' ? 'original' : 'modified',
        author: comment.author,
        authorAvatarUrl: comment.authorAvatarUrl,
        createdAtLabel: formatRelativeTime(comment.createdAt, intlLocale),
        url: comment.url,
        canDelete: false,
        canEdit: false
      }
    ]
  })
}

export function buildPendingInlineReviewComments(
  comments: readonly PendingPRReviewComment[],
  repoId: string,
  prNumber: number
): DecoratedDiffComment[] {
  return comments.map((comment) => ({
    id: `github-pr-pending-comment:${comment.id}`,
    worktreeId: `github-pr:${repoId}:${prNumber}`,
    filePath: comment.path,
    source: 'diff',
    startLine: comment.startLine,
    lineNumber: comment.line,
    body: comment.body,
    createdAt: 0,
    side: comment.side === 'LEFT' ? 'original' : 'modified',
    status: 'pending',
    canDelete: false,
    canEdit: false
  }))
}
