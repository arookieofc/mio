import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'
import type { GitHubSlice } from '../github-slice-contract'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import { isFresh, withBoundedCacheEntry } from '../cache/cache-policy'
import {
  inflightCommentsRequests,
  nextProviderRequestId,
  ownsInflightRequest
} from '../requests/request-coordination'
import { mergePRCommentIntoList } from './pr-comment-cache'
import { getPRCommentRequestScope } from './pr-comment-request-scope'

export const createCommentFetchActions = (
  set: Parameters<StateCreator<AppState>>[0],
  get: Parameters<StateCreator<AppState>>[1]
): Pick<GitHubSlice, 'fetchPRComments' | 'readPRComments'> => {
  const readPRComments: GitHubSlice['readPRComments'] = async (repoPath, prNumber, options) => {
    const { cacheKey, request: requestComments } = getPRCommentRequestScope(
      get,
      repoPath,
      prNumber,
      options
    )
    const cached = get().commentsCache[cacheKey]
    const force = Boolean(options?.force) || options?.userRefresh === true
    if (!force && isFresh(cached)) {
      return cached.data ?? null
    }

    const inflightRequest = inflightCommentsRequests.get(cacheKey)
    // An explicit refresh replaces a read begun before it instead of joining it.
    if (inflightRequest && !options?.userRefresh) {
      return inflightRequest.promise
    }

    const requestId = nextProviderRequestId()
    const requestStartedAt = Date.now()
    // Carry the replaced read's local posts: its reply will no longer publish them.
    const postedComments: PRComment[] = [...(inflightRequest?.postedComments ?? [])]
    let reply: Promise<PRComment[]> | undefined
    const request = (async () => {
      try {
        reply = requestComments('github.prComments', { prNumber, noCache: force }, (args) =>
          window.api.gh.prComments(args)
        )
        // If this read fails, the read it replaced still lands its answer, which is newer than the cache.
        let comments = await reply.catch(async (err: unknown) => {
          if (!inflightRequest?.reply) {
            throw err
          }
          return inflightRequest.reply.catch(() => {
            throw err
          })
        })
        if (!ownsInflightRequest(inflightCommentsRequests, cacheKey, requestId)) {
          // Its callers show the owner's answer, so a late superseded reply cannot repaint older comments.
          await inflightCommentsRequests.get(cacheKey)?.promise
          const latest = get().commentsCache[cacheKey]
          return latest?.data && latest.fetchedAt >= requestStartedAt ? latest.data : comments
        }
        if (postedComments.length > 0) {
          const currentById = new Map(
            (get().commentsCache[cacheKey]?.data ?? []).map((comment) => [comment.id, comment])
          )
          for (const posted of postedComments) {
            comments = mergePRCommentIntoList(comments, currentById.get(posted.id) ?? posted)
          }
        }
        set((s) => ({
          commentsCache: withBoundedCacheEntry(s.commentsCache, cacheKey, {
            data: comments,
            fetchedAt: Date.now()
          })
        }))
        return comments
      } catch (err) {
        console.error('Failed to fetch PR comments:', err)
        return get().commentsCache[cacheKey]?.data ?? null
      } finally {
        if (ownsInflightRequest(inflightCommentsRequests, cacheKey, requestId)) {
          inflightCommentsRequests.delete(cacheKey)
        }
      }
    })()

    inflightCommentsRequests.set(cacheKey, { promise: request, reply, requestId, postedComments })
    return request
  }
  return {
    readPRComments,
    fetchPRComments: async (...args) => (await readPRComments(...args)) ?? []
  }
}
