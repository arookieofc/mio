import { FileCode2, MessageSquare } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useTranslate } from '@/i18n/use-translate'
import { getPrCommentAudienceFilters } from '@/lib/source-control/review/comments/pr-comment-audience-labels'
import type { PRCommentAudienceFilter } from '../../../../../shared/source-control/review-comments/pr-comment-audience'
import type {
  PRReviewCommentJumpEntry,
  PRReviewCommentStatusFilter,
  PRReviewCommentsSummary
} from './pr-review-comments-summary-model'

export function PRReviewCommentsSummaryBar({
  commentFilter,
  commentCounts,
  showAudienceFilter,
  summary,
  statusFilter,
  onAudienceFilterChange,
  onStatusFilterChange,
  onJumpToComment
}: {
  commentFilter: PRCommentAudienceFilter
  commentCounts: Record<PRCommentAudienceFilter, number>
  showAudienceFilter: boolean
  summary: PRReviewCommentsSummary
  statusFilter: PRReviewCommentStatusFilter
  onAudienceFilterChange: (value: PRCommentAudienceFilter) => void
  onStatusFilterChange: (value: PRReviewCommentStatusFilter) => void
  onJumpToComment: (entry: PRReviewCommentJumpEntry) => void | Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const statusFilters: { value: PRReviewCommentStatusFilter; label: string }[] = [
    { value: 'all', label: t('pullRequestReviewComments.filter.all', 'All') },
    { value: 'open', label: t('pullRequestReviewComments.filter.open', 'Open') },
    { value: 'resolved', label: t('pullRequestReviewComments.filter.resolved', 'Resolved') }
  ]

  return (
    <section
      aria-label={t('pullRequestReviewComments.summary.label', 'Review comments')}
      className="min-w-0 divide-y divide-border/50 overflow-hidden rounded-lg border border-border bg-card/50"
    >
      {showAudienceFilter && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 py-2.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t('pullRequestReviewComments.audience.label', 'Authors')}
          </span>
          <ToggleGroup
            type="single"
            value={commentFilter}
            onValueChange={(value) => {
              const next = getPRCommentAudienceFilter(value)
              if (next) {
                onAudienceFilterChange(next)
              }
            }}
            variant="segmented-filter"
            size="xs"
            aria-label={t('pullRequestReviewComments.audience.label', 'Authors')}
          >
            {getPrCommentAudienceFilters().map((filter) => (
              <ToggleGroupItem key={filter.value} value={filter.value}>
                {filter.label}
                <span className="tabular-nums text-muted-foreground">
                  {commentCounts[filter.value]}
                </span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}

      {summary.hasResolutionState && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 px-3 py-2.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t('pullRequestReviewComments.status.label', 'Review threads')}
          </span>
          <ToggleGroup
            type="single"
            value={statusFilter}
            onValueChange={(value) => {
              const next = getReviewThreadStatusFilter(value)
              if (next) {
                onStatusFilterChange(next)
              }
            }}
            variant="segmented-filter"
            size="xs"
            aria-label={t('pullRequestReviewComments.status.label', 'Review threads')}
          >
            {statusFilters.map((filter) => (
              <ToggleGroupItem key={filter.value} value={filter.value}>
                {filter.label}
                <span className="tabular-nums text-muted-foreground">
                  {summary.counts[filter.value]}
                </span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}

      {summary.jumpEntries.length > 0 && (
        <div className="min-w-0">
          <p className="px-3 pt-2.5 text-xs font-medium text-muted-foreground">
            {t('pullRequestReviewComments.jump.label', 'Jump to file')}
          </p>
          <ul className="min-w-0 px-1 py-1">
            {summary.jumpEntries.map((entry) => (
              <li key={`${entry.groupId}:${entry.status}`} className="min-w-0">
                <button
                  type="button"
                  className="flex min-h-8 w-full min-w-0 items-center gap-2 rounded-md px-2 text-left text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  onClick={() => void onJumpToComment(entry)}
                  title={entry.path}
                  aria-label={t('pullRequestReviewComments.jump.toPath', 'Jump to {{path}}', {
                    path: entry.line ? `${entry.path}:${entry.line}` : entry.path
                  })}
                >
                  <FileCode2
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1 break-words font-mono">
                    {entry.path.split('/').pop()}
                    {entry.line && (
                      <span className="tabular-nums text-muted-foreground">:{entry.line}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-2xs text-muted-foreground">
                    {entry.status === 'resolved'
                      ? t('pullRequestReviewComments.filter.resolved', 'Resolved')
                      : t('pullRequestReviewComments.filter.open', 'Open')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {summary.hasResolutionState && summary.counts.all > 0 && (
        <p className="flex items-center gap-1.5 px-3 py-2 text-2xs text-muted-foreground">
          <MessageSquare aria-hidden="true" className="size-3" />
          {t('pullRequestReviewComments.summary.threadCount', '{{count}} review threads', {
            count: summary.counts.all
          })}
        </p>
      )}
    </section>
  )
}

function getPRCommentAudienceFilter(value: string): PRCommentAudienceFilter | null {
  return value === 'all' || value === 'human' || value === 'bot' ? value : null
}

function getReviewThreadStatusFilter(value: string): PRReviewCommentStatusFilter | null {
  return value === 'all' || value === 'open' || value === 'resolved' ? value : null
}
