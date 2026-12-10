import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'
import type { GitHubSlice } from '../github-slice-contract'
import type { GitHubCommentResult } from '../../../../../shared/github/comments/comment-types'
import {
  hasUsableCommentPayload,
  publishPostedPRComment,
  unusablePRCommentWriteResult
} from './pr-comment-cache'
import { getPRCommentRequestScope } from './pr-comment-request-scope'

export const createConversationCommentActions = (
  set: Parameters<StateCreator<AppState>>[0],
  get: Parameters<StateCreator<AppState>>[1]
): Pick<GitHubSlice, 'addPRConversationComment'> => ({
  addPRConversationComment: async (repoPath, prNumber, body, options) => {
    try {
      const { cacheKey, request } = getPRCommentRequestScope(get, repoPath, prNumber, options)
      const result: GitHubCommentResult = await request(
        'github.addIssueComment',
        { number: prNumber, body, type: 'pr' },
        (args) => window.api.gh.addIssueComment(args)
      )
      if (!hasUsableCommentPayload(result)) {
        return unusablePRCommentWriteResult(result)
      }
      publishPostedPRComment(set, cacheKey, result.comment)
      return result
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : String(err) }
    }
  }
})
