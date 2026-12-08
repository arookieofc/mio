import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'
import type { GitHubSlice } from '../github-slice-contract'
import {
  markPRCommentThreadResolved,
  restorePRCommentThreadSnapshot
} from '@/lib/source-control/review/comments/pr-comment-thread-resolution'
import { getPRCommentRequestScope } from '../comments/pr-comment-request-scope'
import { updateCachedPRComments } from '../comments/pr-comment-cache'
import {
  reviewThreadInFlightKey,
  withReviewThreadInFlight
} from './review-thread-resolution-in-flight'

export const createReviewThreadActions = (
  set: Parameters<StateCreator<AppState>>[0],
  get: Parameters<StateCreator<AppState>>[1]
): Pick<GitHubSlice, 'resolveReviewThread'> => ({
  resolveReviewThread: async (repoPath, prNumber, threadId, resolve, options) => {
    try {
      const { cacheKey, request } = getPRCommentRequestScope(get, repoPath, prNumber, options)

      const inFlightKey = reviewThreadInFlightKey(cacheKey, threadId)
      // Why: overlapping opposite requests can settle in either order; true keeps callers from toasting or rolling back.
      if (get().reviewThreadResolutionsInFlight[inFlightKey] !== undefined) {
        return true
      }
      set((s) => withReviewThreadInFlight(s, inFlightKey, threadId))
      try {
        const previousThreadComments =
          get().commentsCache[cacheKey]?.data?.filter((comment) => comment.threadId === threadId) ??
          []
        if (previousThreadComments.length > 0) {
          updateCachedPRComments(set, cacheKey, (comments) =>
            markPRCommentThreadResolved(comments, threadId, resolve)
          )
        }

        let ok = false
        try {
          ok = await request('github.resolveReviewThread', { threadId, resolve }, (args) =>
            window.api.gh.resolveReviewThread(args)
          )
        } catch (err) {
          console.error('Failed to update review thread:', err)
          ok = false
        }
        if (!ok && previousThreadComments.length > 0) {
          updateCachedPRComments(set, cacheKey, (comments) =>
            restorePRCommentThreadSnapshot(comments, previousThreadComments)
          )
        }
        return ok
      } finally {
        set((s) => withReviewThreadInFlight(s, inFlightKey, null))
      }
    } catch {
      return false
    }
  }
})
