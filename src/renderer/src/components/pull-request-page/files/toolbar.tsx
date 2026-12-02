import React, { useState } from 'react'
import { PanelLeftOpen, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { isPRFileViewed } from '@/components/github/pr-file-content-size'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store/index'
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
  commitSelector,
  showViewedProgress = true,
  review
}: {
  files: GitHubPRFile[]
  fileTreeCollapsed: boolean
  allSectionsCollapsed: boolean
  sideBySide: boolean
  onShowFileTree: () => void
  onToggleAllCollapsed: () => void
  onToggleSideBySide: () => void
  commitSelector?: React.ReactNode
  showViewedProgress?: boolean
  review?: Pick<
    PRFilesCombinedDiffViewerProps,
    'repoPath' | 'repoId' | 'sourceContext' | 'prNumber' | 'prRepo'
  > &
    Pick<
      React.ComponentProps<typeof PRReviewSubmitForm>,
      'onSubmitted' | 'commitId' | 'pendingComments' | 'onRemovePending' | 'onPendingSubmitted'
    >
}): React.JSX.Element {
  const t = useTranslate()
  const [reviewOpen, setReviewOpen] = useState(false)
  const diffShowWhitespace = useAppStore((s) => s.settings?.diffShowWhitespace === true)
  const diffWordWrap = useAppStore((s) => s.settings?.diffWordWrap === true)
  const updateSettings = useAppStore((s) => s.updateSettings)
  const diffLayout = sideBySide ? 'split' : 'unified'
  const diffLayoutLabel = t('auto.components.PullRequestPage.diffLayout', 'Diff layout')
  const diffSettingsLabel = t('auto.components.PullRequestPage.diffSettings', 'Diff settings')
  const fileCountLabel = showViewedProgress
    ? t('auto.components.PullRequestPage.filesViewed', '{{viewed}} / {{count}} files viewed', {
        viewed: files.filter(isPRFileViewed).length,
        count: files.length,
        defaultValue_one: '{{viewed}} / {{count}} file viewed'
      })
    : t('auto.components.editor.CombinedDiffViewer.changedFiles', '{{count}} changed files', {
        count: files.length,
        defaultValue_one: '{{count}} changed file'
      })
  const reviewLabel = review?.pendingComments?.length
    ? t('auto.components.PullRequestPage.finishYourReview', 'Finish your review')
    : t('auto.components.PullRequestPage.reviewChanges', 'Review changes')

  return (
    <div className="sticky top-0 z-20 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border bg-background px-3 py-1.5">
      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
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
                <PanelLeftOpen className="size-3.5" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {t('auto.components.PullRequestPage.319cf2d54b', 'Show file tree')}
            </TooltipContent>
          </Tooltip>
        )}
        {commitSelector != null && <div className="min-w-0 max-w-full">{commitSelector}</div>}
        <span role="status" className="min-w-0 text-xs text-muted-foreground tabular-nums">
          {fileCountLabel}
        </span>
      </div>
      <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2">
        <DropdownMenu modal={false}>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-xs"
                  aria-label={diffSettingsLabel}
                >
                  <Settings2 className="size-3.5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{diffSettingsLabel}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent
            align="end"
            collisionPadding={8}
            className="w-56 min-w-0 max-w-(--radix-dropdown-menu-content-available-width)"
          >
            <DropdownMenuLabel>{diffLayoutLabel}</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              aria-label={diffLayoutLabel}
              value={diffLayout}
              onValueChange={(layout) => {
                if (layout !== diffLayout) {
                  onToggleSideBySide()
                }
              }}
            >
              <DropdownMenuRadioItem value="unified">
                {t('auto.components.PullRequestPage.unifiedDiff', 'Unified')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="split">
                {t('auto.components.PullRequestPage.splitDiff', 'Split')}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={diffShowWhitespace}
              onCheckedChange={(checked) => void updateSettings({ diffShowWhitespace: checked })}
            >
              {t(
                'auto.components.PullRequestPage.showWhitespaceChanges',
                'Show whitespace changes'
              )}
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={diffWordWrap}
              onCheckedChange={(checked) => void updateSettings({ diffWordWrap: checked })}
            >
              {t('auto.components.PullRequestPage.wordWrap', 'Word wrap')}
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem inset onSelect={onToggleAllCollapsed}>
              {allSectionsCollapsed
                ? t('auto.components.PullRequestPage.eb722a5a8c', 'Expand All')
                : t('auto.components.PullRequestPage.dd94111c18', 'Collapse All')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {review && (
          <Popover open={reviewOpen} onOpenChange={setReviewOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                size="xs"
                className="h-auto min-h-6 max-w-full whitespace-normal"
              >
                {reviewLabel}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              aria-label={reviewLabel}
              collisionPadding={8}
              wheelScroll
              className="w-80 max-w-(--radix-popover-content-available-width)"
            >
              <PRReviewSubmitForm
                {...review}
                className="scrollbar-sleek max-h-(--radix-popover-content-available-height) overflow-y-auto overscroll-contain p-3"
                onSubmitted={() => {
                  setReviewOpen(false)
                  review.onSubmitted()
                }}
              />
            </PopoverContent>
          </Popover>
        )}
      </div>
    </div>
  )
}
