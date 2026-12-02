import React, { useId } from 'react'
import { MessageSquare } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/class-names'
import {
  getPRCommentAudienceEmptyLabel,
  getPrCommentAudienceFilters
} from '@/lib/source-control/review/comments/pr-comment-audience-labels'
import type { PRCommentAudienceFilter } from '../../../../../shared/source-control/review-comments/pr-comment-audience'
import type { PRConversationEntry } from '../../../../../shared/source-control/review-comments/pr-conversation-entries'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import type { GitHubPRFile } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { PRComment } from '../../../../../shared/github/comments/comment-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { MentionOption } from '../page-types'
import { useTranslate } from '@/i18n/use-translate'
import { ConversationCommentGroup } from './comment-group'
import { CommentAudienceFilterLoading, CommentCardsLoading } from './conversation-loading'
import { ConversationTabTimelineActivity } from '../../github-item-dialog/discuss-item/conversation-tab-timeline'

type CommentEntry = Extract<PRConversationEntry, { kind: 'comment' }>

function matchReviewBodies(entries: PRConversationEntry[]): {
  bodiesByReviewId: Map<string, CommentEntry>
  attachedBodyIds: Set<string>
} {
  const bodiesByUrl = new Map<string, CommentEntry>()
  for (const entry of entries) {
    if (entry.kind === 'comment' && entry.group.kind === 'standalone' && entry.group.comment.url) {
      bodiesByUrl.set(entry.group.comment.url, entry)
    }
  }

  const bodiesByReviewId = new Map<string, CommentEntry>()
  const attachedBodyIds = new Set<string>()
  for (const entry of entries) {
    if (entry.kind !== 'activity' || entry.activity.event !== 'reviewed' || !entry.activity.url) {
      continue
    }
    const body = bodiesByUrl.get(entry.activity.url)
    // Reviews and their summaries come from separate reads. Keep each at its own time if they differ.
    if (body && Date.parse(body.createdAt) === Date.parse(entry.createdAt)) {
      bodiesByReviewId.set(entry.id, body)
      attachedBodyIds.add(body.id)
      bodiesByUrl.delete(entry.activity.url)
    }
  }
  return { bodiesByReviewId, attachedBodyIds }
}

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
  const showAudienceEmpty = !loadingSkeleton && comments.length > 0 && visibleComments.length === 0
  const { bodiesByReviewId, attachedBodyIds } = matchReviewBodies(conversationEntries)
  return (
    <>
      <h2 id={headingId} className="pt-1 text-sm font-medium text-foreground">
        {t('auto.components.GitHubItemDialog.timeline.activity', 'Activity')}
      </h2>

      {loadingSkeleton && itemType === 'pr' && <CommentAudienceFilterLoading />}

      {!loadingSkeleton && itemType === 'pr' && comments.length > 0 && (
        <div
          role="group"
          aria-label={t('auto.components.PullRequestPage.3463d10a63', 'Comments')}
          className="grid grid-cols-3 rounded-lg border border-border/50 bg-background p-0.5"
        >
          {getPrCommentAudienceFilters().map((filter) => {
            const isActive = commentFilter === filter.value
            return (
              <Button
                key={filter.value}
                type="button"
                variant={isActive ? 'secondary' : 'ghost-muted'}
                size="toolbar"
                className="h-auto min-h-8 whitespace-normal"
                aria-pressed={isActive}
                onClick={() => onFilterChange(filter.value)}
              >
                <span>{filter.label}</span>
                <span className="tabular-nums">{commentCounts[filter.value]}</span>
              </Button>
            )
          })}
        </div>
      )}

      {showAudienceEmpty && (
        <p role="status" className="text-sm text-muted-foreground">
          {getPRCommentAudienceEmptyLabel(commentFilter, t)}
        </p>
      )}

      {loadingSkeleton ? (
        <CommentCardsLoading />
      ) : conversationEntries.length > 0 ? (
        <ol role="list" aria-labelledby={headingId} className="min-w-0">
          {conversationEntries.map((entry) => {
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
      ) : !showAudienceEmpty ? (
        <p className="text-sm text-muted-foreground">
          {timelineItemsLength > 0 || itemType === 'issue'
            ? t('auto.components.GitHubItemDialog.timeline.noActivity', 'No activity yet.')
            : t('auto.components.PullRequestPage.d2d589556c', 'No comments yet.')}
        </p>
      ) : null}
    </>
  )
}
