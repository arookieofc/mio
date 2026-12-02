import React from 'react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger
} from '@/components/ui/accordion'
import {
  getPRCommentGroupCount,
  getPRCommentGroupId,
  getPRCommentGroupRoot,
  isResolvedPRCommentGroup,
  type PRCommentGroup
} from '../../../../../shared/source-control/review-comments/pr-comment-groups'
import { useTranslate } from '@/i18n/use-translate'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import type { GitHubPRFile } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { MentionOption } from '../page-types'
import { ConversationCommentCard } from './comment-card'

export function ConversationCommentGroup({
  group,
  itemType,
  repoPath,
  repoId,
  sourceContext,
  prNumber,
  prRepo,
  files,
  headSha,
  baseSha,
  markdownGitHubRepo,
  mentionOptions,
  resolvedReplyingTo,
  onToggleReply,
  onSubmitReply
}: {
  group: PRCommentGroup
  itemType: 'issue' | 'pr'
  repoPath: string | null
  repoId: string
  sourceContext?: TaskSourceContext | null
  prNumber: number
  prRepo: GitHubOwnerRepo | null
  files: GitHubPRFile[]
  headSha: string | undefined
  baseSha: string | undefined
  markdownGitHubRepo: { owner: string; repo: string; host?: string } | null
  mentionOptions: MentionOption[]
  resolvedReplyingTo: number | null
  onToggleReply: (commentId: number) => void
  onSubmitReply: (comment: PRComment, replyBody: string) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const cardProps = {
    itemType,
    repoPath,
    repoId,
    sourceContext,
    prNumber,
    prRepo,
    files,
    headSha,
    baseSha,
    markdownGitHubRepo,
    mentionOptions,
    resolvedReplyingTo,
    onToggleReply,
    onSubmitReply
  }
  const groupId = getPRCommentGroupId(group)
  const root = getPRCommentGroupRoot(group)
  const cards = (
    <>
      <ConversationCommentCard key={root.id} comment={root} {...cardProps} />
      {group.kind === 'thread' && group.replies.length > 0 && (
        <div className="ms-2 flex min-w-0 flex-col gap-2 border-s border-border ps-3">
          {group.replies.map((reply) => (
            <ConversationCommentCard key={reply.id} comment={reply} {...cardProps} />
          ))}
        </div>
      )}
    </>
  )

  if (!isResolvedPRCommentGroup(group)) {
    return (
      <div key={groupId} className="flex min-w-0 flex-col gap-2">
        {cards}
      </div>
    )
  }

  const count = getPRCommentGroupCount(group)
  return (
    <div
      key={groupId}
      className="min-w-0 rounded-xl border border-border bg-card text-card-foreground"
    >
      <Accordion type="single" collapsible>
        <AccordionItem value={groupId}>
          <div className="rounded-t-xl bg-muted/60 px-3 hover:bg-accent has-data-[state=closed]:rounded-b-xl">
            <AccordionTrigger className="min-h-11 min-w-0 cursor-pointer justify-start [&>svg]:order-first [&>svg]:-rotate-90 [&[data-state=open]>svg]:rotate-0">
              <span className="min-w-0 wrap-anywhere">
                {group.kind === 'thread'
                  ? t(
                      'auto.components.PullRequestPage.resolvedThreadBy',
                      'Resolved thread by {{author}}',
                      {
                        author: root.author
                      }
                    )
                  : t(
                      'auto.components.PullRequestPage.resolvedCommentBy',
                      'Resolved comment by {{author}}',
                      {
                        author: root.author
                      }
                    )}
                {count > 1 ? ` (${count})` : ''}
              </span>
            </AccordionTrigger>
          </div>
          <AccordionContent>
            <div className="flex min-w-0 flex-col gap-2 border-t border-border px-3 pt-3">
              {cards}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
