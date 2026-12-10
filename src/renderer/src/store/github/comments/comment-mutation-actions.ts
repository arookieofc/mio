import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'
import type { GitHubSlice } from '../github-slice-contract'
import type {
  GitHubCommentResult,
  PRComment
} from '../../../../../shared/github/comments/comment-types'
import {
  restoreReactionOnSubject,
  setReactionOnSubject
} from '@/lib/source-control/review/comments/pr-comment-reactions'
import {
  hasUsableCommentPayload,
  publishPostedPRComment,
  unusablePRCommentWriteResult,
  updateCachedPRComments
} from './pr-comment-cache'
import { getPRCommentRequestScope } from './pr-comment-request-scope'

export const createCommentMutationActions = (
  set: Parameters<StateCreator<AppState>>[0],
  get: Parameters<StateCreator<AppState>>[1]
): Pick<GitHubSlice, 'addPRReviewCommentReply' | 'setPRCommentReaction'> => ({
  addPRReviewCommentReply: async (repoPath, prNumber, commentId, body, options) => {
    try {
      const { cacheKey, request } = getPRCommentRequestScope(get, repoPath, prNumber, options)
      const result: GitHubCommentResult = await request(
        'github.addPRReviewCommentReply',
        {
          prNumber,
          commentId,
          body,
          threadId: options?.threadId,
          path: options?.path,
          line: options?.line
        },
        (args) => window.api.gh.addPRReviewCommentReply(args)
      )
      if (!hasUsableCommentPayload(result)) {
        return unusablePRCommentWriteResult(result)
      }
      const comment: PRComment = {
        ...result.comment,
        threadId: result.comment.threadId ?? options?.threadId,
        path: result.comment.path ?? options?.path,
        line: result.comment.line ?? options?.line
      }
      publishPostedPRComment(set, cacheKey, comment)
      return { ok: true, comment }
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  },

  setPRCommentReaction: async (
    repoPath,
    prNumber,
    reactionSubjectId,
    content,
    reacted,
    options
  ) => {
    try {
      const { cacheKey, request } = getPRCommentRequestScope(get, repoPath, prNumber, options)
      const previousComment = get().commentsCache[cacheKey]?.data?.find(
        (comment) => comment.reactionSubjectId === reactionSubjectId
      )
      const previousReaction = previousComment?.reactions?.find(
        (reaction) => reaction.content === content
      )
      updateCachedPRComments(set, cacheKey, (comments) =>
        setReactionOnSubject(comments, reactionSubjectId, content, reacted)
      )

      let ok = false
      try {
        ok = await request(
          'github.setPRCommentReaction',
          { reactionSubjectId, content, reacted },
          (args) => window.api.gh.setPRCommentReaction(args)
        )
      } catch (err) {
        console.error('Failed to update PR comment reaction:', err)
      }
      if (!ok && previousComment) {
        updateCachedPRComments(set, cacheKey, (comments) =>
          restoreReactionOnSubject(comments, reactionSubjectId, content, previousReaction)
        )
      }
      return ok
    } catch {
      return false
    }
  }
})
