import type { MobileRpcSendParams } from '../../transport/rpc/mobile-rpc-send-contract'
import type { RpcResponse } from '../../transport/rpc/rpc-wire-types'
import type { UnvalidatedRpcRequestPort } from '../../transport/rpc/unvalidated-rpc-request-port'
import type { DetailComment } from '../mobile-tasks-provider-detail-types'
import {
  githubIssueCommentWrite,
  githubReviewCommentReplyWrite
} from './mobile-task-item-comment-operations'
import { commentAuthor } from './mobile-tasks-item-comments'

type ReplyTarget = Pick<MobileRpcSendParams<'github.addIssueComment'>, 'repo' | 'number' | 'prRepo'>

export function prepareGitHubTaskReply(type: 'issue' | 'pr', comment: DetailComment, body: string) {
  const { id, threadId, path, line } = comment
  const anchor =
    type === 'pr' && path && typeof line === 'number' && typeof id === 'number'
      ? { commentId: id, threadId, path, line }
      : null
  const postedBody = anchor ? body : `@${commentAuthor(comment)} ${body}`

  return {
    postedBody,
    start(client: UnvalidatedRpcRequestPort, { repo, number, prRepo }: ReplyTarget) {
      const options = { timeoutMs: 30_000 }
      const operation = anchor ? githubReviewCommentReplyWrite : githubIssueCommentWrite
      const pending = anchor
        ? githubReviewCommentReplyWrite.request(
            client,
            { repo, prNumber: number, prRepo, body, ...anchor },
            options
          )
        : githubIssueCommentWrite.request(
            client,
            { repo, number, prRepo, body: postedBody, type },
            options
          )
      return {
        pending,
        read(response: RpcResponse) {
          const result = operation.interpret(response)
          if (result.ok === false) {
            throw new Error(result.error ?? 'Failed to reply')
          }
          return result.comment
        }
      }
    },
    localEcho(): DetailComment {
      return {
        id: `local-${Date.now()}`,
        body,
        createdAt: new Date().toISOString(),
        author: 'You',
        path: comment.path,
        line: comment.line,
        threadId: comment.threadId
      }
    }
  }
}
