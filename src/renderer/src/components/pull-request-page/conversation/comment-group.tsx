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
  expanded = false,
  onExpandedChange,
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
  expanded?: boolean
  onExpandedChange?: (expanded: boolean) => void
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
  const isThread = group.kind === 'thread'
  const resolved = isResolvedPRCommentGroup(group)
  const accordionValue = expanded ? groupId : ''
  const cards = (
    <>
      <ConversationCommentCard
        key={root.id}
        comment={root}
        {...cardProps}
        flat={isThread || resolved}
        showDiffContext={isThread}
      />
      {group.kind === 'thread' && group.replies.length > 0 && (
        <>
          {group.replies.map((reply) => (
            <ConversationCommentCard key={reply.id} comment={reply} {...cardProps} flat />
          ))}
        </>
      )}
    </>
  )

  if (!resolved) {
    return (
      <div
        key={groupId}
        data-review-comment-group={groupId}
        tabIndex={-1}
        className={
          isThread
            ? 'min-w-0 divide-y divide-border/50 overflow-hidden rounded-lg border border-border bg-card/50 outline-none focus-visible:ring-2 focus-visible:ring-ring'
            : 'flex min-w-0 flex-col gap-2 outline-none focus-visible:ring-2 focus-visible:ring-ring'
        }
      >
        {cards}
      </div>
    )
  }

  const count = getPRCommentGroupCount(group)
  return (
    <div
      key={groupId}
      data-review-comment-group={groupId}
      tabIndex={-1}
      className="min-w-0 rounded-xl border border-border bg-card text-card-foreground"
    >
      <Accordion
        type="single"
        collapsible
        value={accordionValue}
        onValueChange={(value) => {
          if (value === groupId) {
            onExpandedChange?.(true)
          } else {
            onExpandedChange?.(false)
          }
        }}
      >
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
            <div className="flex min-w-0 flex-col divide-y divide-border/50 border-t border-border px-3">
              {cards}
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  )
}
