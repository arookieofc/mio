import React, { useState } from 'react'
import { PanelLeftOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { isPRFileViewed } from '@/components/github/pr-file-content-size'
import { useTranslate } from '@/i18n/use-translate'
import type { GitHubPRFile } from '../../../../../shared/github/pull-requests/pull-request-types'
import { PRReviewSubmitForm } from '../reviews/submit-form'
import type { PRFilesCombinedDiffViewerProps } from '@/components/github/pr-file-diff-mapping'

export function PRFilesDiffToolbar({
  files,
  fileTreeCollapsed,
  allSectionsCollapsed,
  sideBySide,
  onShowFileTree,
  onToggleAllCollapsed,
  onToggleSideBySide,
  review
}: {
  files: GitHubPRFile[]
  fileTreeCollapsed: boolean
  allSectionsCollapsed: boolean
  sideBySide: boolean
  onShowFileTree: () => void
  onToggleAllCollapsed: () => void
  onToggleSideBySide: () => void
  review?: Pick<
    PRFilesCombinedDiffViewerProps,
    'repoPath' | 'repoId' | 'sourceContext' | 'prNumber' | 'prRepo'
  > & { onSubmitted: () => void }
}): React.JSX.Element {
  const t = useTranslate()
  const [reviewOpen, setReviewOpen] = useState(false)
  return (
    <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between gap-3 border-b border-border bg-background px-3 py-1.5">
      <div className="flex min-w-0 items-center gap-2">
        {fileTreeCollapsed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('auto.components.PullRequestPage.319cf2d54b', 'Show file tree')}
                onClick={onShowFileTree}
              >
                <PanelLeftOpen className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {t('auto.components.PullRequestPage.319cf2d54b', 'Show file tree')}
            </TooltipContent>
          </Tooltip>
        )}
        <span className="truncate text-xs text-muted-foreground">
          {t('auto.components.PullRequestPage.filesViewed', '{{viewed}} / {{count}} files viewed', {
            viewed: files.filter(isPRFileViewed).length,
            count: files.length,
            defaultValue_one: '{{viewed}} / {{count}} file viewed'
          })}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="w-20 justify-start px-0 text-muted-foreground hover:bg-transparent hover:text-foreground"
          onClick={onToggleAllCollapsed}
        >
          {allSectionsCollapsed
            ? t('auto.components.PullRequestPage.eb722a5a8c', 'Expand All')
            : t('auto.components.PullRequestPage.dd94111c18', 'Collapse All')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="w-24 justify-center text-muted-foreground shadow-none hover:text-foreground"
          onClick={onToggleSideBySide}
        >
          {sideBySide
            ? t('auto.components.PullRequestPage.e5f4a24f78', 'Inline')
            : t('auto.components.PullRequestPage.1378d79e83', 'Side by Side')}
        </Button>
        {review && (
          <Popover open={reviewOpen} onOpenChange={setReviewOpen}>
            <PopoverTrigger asChild>
              <Button type="button" size="xs">
                {t('auto.components.PullRequestPage.submitReview', 'Submit review')}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80">
              <PRReviewSubmitForm
                repoPath={review.repoPath}
                repoId={review.repoId}
                sourceContext={review.sourceContext}
                prNumber={review.prNumber}
                prRepo={review.prRepo}
                onSubmitted={() => {
                  setReviewOpen(false)
                  review.onSubmitted()
                }}
              />
            </PopoverContent>
          </Popover>
        )}{' '}
      </div>
    </div>
  )
}
