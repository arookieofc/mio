import type {
  GitHubCommentResult,
  PRComment
} from '../../../../../shared/github/comments/comment-types'
import type { StoreApi } from 'zustand'
import { translate } from '@/i18n/i18n'
import type { AppState } from '../../types'
import { withBoundedCacheEntry } from '../cache/cache-policy'
import { inflightCommentsRequests } from '../requests/request-coordination'

export function updateCachedPRComments(
  set: StoreApi<AppState>['setState'],
  cacheKey: string,
  update: (comments: PRComment[]) => PRComment[]
): void {
  set((state) => {
    const entry = state.commentsCache[cacheKey]
    return entry?.data
      ? {
          commentsCache: {
            ...state.commentsCache,
            [cacheKey]: { ...entry, data: update(entry.data) }
          }
        }
      : state
  })
}

export function publishPostedPRComment(
  set: StoreApi<AppState>['setState'],
  cacheKey: string,
  comment: PRComment
): void {
  set((state) => ({
    commentsCache: withBoundedCacheEntry(state.commentsCache, cacheKey, {
      data: mergePRCommentIntoList(state.commentsCache[cacheKey]?.data, comment),
      fetchedAt: Date.now()
    })
  }))
  inflightCommentsRequests.get(cacheKey)?.postedComments.push(comment)
}

export function unusablePRCommentWriteResult(result: GitHubCommentResult): GitHubCommentResult {
  return result.ok
    ? {
        ok: false,
        error: translate(
          'auto.store.slices.github.f129c42773',
          'GitHub did not return the new comment.'
        )
      }
    : result
}

function commentTimestamp(comment: PRComment): number {
  const timestamp = new Date(comment.createdAt).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

export function mergePRCommentIntoList(
  comments: readonly PRComment[] | null | undefined,
  incoming: PRComment
): PRComment[] {
  const byId = new Map<number, PRComment>()
  for (const comment of comments ?? []) {
    byId.set(comment.id, comment)
  }
  const previous = byId.get(incoming.id)
  byId.set(incoming.id, {
    ...previous,
    ...incoming,
    bodyImageUrls: incoming.bodyImageUrls,
    threadId: incoming.threadId ?? previous?.threadId,
    path: incoming.path ?? previous?.path,
    line: incoming.line ?? previous?.line,
    startLine: incoming.startLine ?? previous?.startLine,
    isResolved: incoming.isResolved ?? previous?.isResolved,
    isOutdated: incoming.isOutdated ?? previous?.isOutdated
  })
  return Array.from(byId.values()).sort((a, b) => commentTimestamp(a) - commentTimestamp(b))
}

export function hasUsableCommentPayload(result: GitHubCommentResult): result is {
  ok: true
  comment: PRComment
} {
  return (
    result.ok &&
    typeof result.comment?.id === 'number' &&
    Number.isSafeInteger(result.comment.id) &&
    result.comment.id > 0 &&
    typeof result.comment.body === 'string' &&
    typeof result.comment.createdAt === 'string'
  )
}
