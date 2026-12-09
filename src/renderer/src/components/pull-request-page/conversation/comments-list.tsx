import React, { useId, useRef, useState } from 'react'
import { MessageSquare } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { getPRCommentAudienceEmptyLabel } from '@/lib/source-control/review/comments/pr-comment-audience-labels'
import type { PRCommentAudienceFilter } from '../../../../../shared/source-control/review-comments/pr-comment-audience'
import type { PRConversationEntry } from '../../../../../shared/source-control/review-comments/pr-conversation-entries'
import { getPRCommentGroupId } from '../../../../../shared/source-control/review-comments/pr-comment-groups'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import type { GitHubPRFile } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { MentionOption } from '../page-types'
import { useTranslate } from '@/i18n/use-translate'
import { ConversationCommentGroup } from './comment-group'
import { CommentAudienceFilterLoading, CommentCardsLoading } from './conversation-loading'
import { ConversationTabTimelineActivity } from '../../github-item-dialog/discuss-item/conversation-tab-timeline'
import { PRReviewCommentsSummaryBar } from './PRReviewCommentsSummaryBar'
import {
  filterPRReviewConversationEntries,
  matchPRReviewCommentBodies,
  summarizePRReviewComments,
  type PRReviewCommentStatusFilter
} from './pr-review-comments-summary-model'
import { jumpToReviewThread } from './review-thread-jump-scroll'

export function ConversationCommentsList({
  itemType,
  comments,
  loadingSkeleton = false,
  visibleComments,
  conversationEntries,
  timelineItemsLength,
  commentFilter,
  commentCounts,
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
  onFilterChange,
  onToggleReply,
  onSubmitReply
}: {
  itemType: 'issue' | 'pr'
  comments: PRComment[]
  /** Cold read: no details yet. Never shows "No comments yet." before a read confirms it. */
  loadingSkeleton?: boolean
  visibleComments: PRComment[]
  conversationEntries: PRConversationEntry[]
  timelineItemsLength: number
  commentFilter: PRCommentAudienceFilter
  commentCounts: Record<PRCommentAudienceFilter, number>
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
  onFilterChange: (value: PRCommentAudienceFilter) => void
  onToggleReply: (commentId: number) => void
  onSubmitReply: (comment: PRComment, replyBody: string) => Promise<boolean>
}): React.JSX.Element {
  const t = useTranslate()
  const headingId = useId()
  const listRef = useRef<HTMLOListElement | null>(null)
  const [statusFilter, setStatusFilter] = useState<PRReviewCommentStatusFilter>('all')
  const [expandedGroupIds, setExpandedGroupIds] = useState<ReadonlySet<string>>(() => new Set())
  const showAudienceEmpty = !loadingSkeleton && comments.length > 0 && visibleComments.length === 0
  const summary = summarizePRReviewComments(conversationEntries)
  const effectiveStatusFilter = summary.hasResolutionState ? statusFilter : 'all'
  const visibleEntries = filterPRReviewConversationEntries(
    conversationEntries,
    effectiveStatusFilter
  )
  const { bodiesByReviewId, attachedBodyIds } = matchPRReviewCommentBodies(conversationEntries)
  const hasVisibleThread = visibleEntries.some(
    (entry) => entry.kind === 'comment' && !attachedBodyIds.has(entry.id)
  )
  const emptyStatus =
    effectiveStatusFilter !== 'all' && !hasVisibleThread
      ? effectiveStatusFilter === 'open'
        ? t('pullRequestReviewComments.empty.open', 'No open review threads.')
        : t('pullRequestReviewComments.empty.resolved', 'No resolved review threads.')
      : null
  return (
    <>
      <h2 id={headingId} className="pt-1 text-sm font-medium text-foreground">
        {t('auto.components.GitHubItemDialog.timeline.activity', 'Activity')}
      </h2>

      {loadingSkeleton && itemType === 'pr' && <CommentAudienceFilterLoading />}

      {!loadingSkeleton && itemType === 'pr' && comments.length > 0 && (
        <PRReviewCommentsSummaryBar
          commentFilter={commentFilter}
          commentCounts={commentCounts}
          showAudienceFilter
          summary={summary}
          statusFilter={effectiveStatusFilter}
          onAudienceFilterChange={onFilterChange}
          onStatusFilterChange={setStatusFilter}
          onJumpToComment={async (entry) => {
            setStatusFilter('all')
            setExpandedGroupIds((current) =>
              current.has(entry.groupId) ? current : new Set(current).add(entry.groupId)
            )
            // The target may have been filtered out; render the full list before scrolling to it.
            await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
            jumpToReviewThread(listRef, entry.groupId)
          }}
        />
      )}

      {showAudienceEmpty && !emptyStatus && (
        <p role="status" className="text-sm text-muted-foreground">
          {getPRCommentAudienceEmptyLabel(commentFilter, t)}
        </p>
      )}

      {emptyStatus && (
        <p role="status" className="text-sm text-muted-foreground">
          {emptyStatus}
        </p>
      )}

      {loadingSkeleton ? (
        <CommentCardsLoading />
      ) : visibleEntries.length > 0 ? (
        <ol ref={listRef} role="list" aria-labelledby={headingId} className="min-w-0">
          {visibleEntries.map((entry) => {
            if (attachedBodyIds.has(entry.id)) {
              return null
            }
            const comment = entry.kind === 'comment' ? entry : bodiesByReviewId.get(entry.id)
            return (
              <li
                key={entry.id}
                className="relative min-w-0 py-2 before:pointer-events-none before:absolute before:inset-y-0 before:start-3 before:w-px before:bg-border first:before:top-5 last:before:bottom-auto last:before:h-5 only:before:hidden"
              >
                {entry.kind === 'activity' ? (
                  <ConversationTabTimelineActivity activity={entry.activity} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="absolute start-0 top-2 flex size-6 items-center justify-center rounded-full border border-border bg-muted text-muted-foreground"
                  >
                    <MessageSquare className="size-3.5" />
                  </span>
                )}
                {comment && (
                  <div className={cn('min-w-0 ps-9', entry.kind === 'activity' && 'pt-2')}>
                    <ConversationCommentGroup
                      group={comment.group}
                      expanded={expandedGroupIds.has(getPRCommentGroupId(comment.group))}
                      onExpandedChange={(expanded) => {
                        const groupId = getPRCommentGroupId(comment.group)
                        setExpandedGroupIds((current) => {
                          if (current.has(groupId) === expanded) {
                            return current
                          }
                          const next = new Set(current)
                          if (expanded) {
                            next.add(groupId)
                          } else {
                            next.delete(groupId)
                          }
                          return next
                        })
                      }}
                      repoPath={repoPath}
                      repoId={repoId}
                      sourceContext={sourceContext}
                      itemType={itemType}
                      prNumber={prNumber}
                      prRepo={prRepo}
                      files={files}
                      headSha={headSha}
                      baseSha={baseSha}
                      markdownGitHubRepo={markdownGitHubRepo}
                      mentionOptions={mentionOptions}
                      resolvedReplyingTo={resolvedReplyingTo}
                      onToggleReply={onToggleReply}
                      onSubmitReply={onSubmitReply}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ol>
      ) : !showAudienceEmpty && !emptyStatus ? (
        <p className="text-sm text-muted-foreground">
          {timelineItemsLength > 0 || itemType === 'issue'
            ? t('auto.components.GitHubItemDialog.timeline.noActivity', 'No activity yet.')
            : t('auto.components.PullRequestPage.d2d589556c', 'No comments yet.')}
        </p>
      ) : null}
    </>
  )
}
