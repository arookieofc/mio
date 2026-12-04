import React from 'react'
import { Check, Plus, Settings } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Command, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TextTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { GitHubUserAvatar } from '@/components/github/github-user-avatar'
import { useTranslate } from '@/i18n/use-translate'
import type { GitHubAssignableUser } from '../../../../../shared/github/pull-requests/pull-request-types'

export function ReviewerPicker({
  open,
  submitting,
  canRequestReview,
  triggerRef,
  reviewerInput,
  reviewerInputRef,
  reviewerMetadataLoading,
  reviewerMetadataError,
  candidates,
  enteredReviewerLogins,
  selectedReviewerLogins,
  onOpenChange,
  onInputChange,
  onToggleReviewer,
  onRequestEnteredReviewers
}: {
  open: boolean
  submitting: boolean
  canRequestReview: boolean
  triggerRef: React.RefObject<HTMLButtonElement | null>
  reviewerInput: string
  reviewerInputRef: React.RefObject<HTMLInputElement | null>
  reviewerMetadataLoading: boolean
  reviewerMetadataError?: string | null
  candidates: readonly GitHubAssignableUser[]
  enteredReviewerLogins: readonly string[]
  selectedReviewerLogins: ReadonlySet<string>
  onOpenChange: (nextOpen: boolean) => void
  onInputChange: (value: string) => void
  onToggleReviewer: (reviewer: GitHubAssignableUser) => void
  onRequestEnteredReviewers: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const editLabel = t('auto.components.PullRequestPage.editReviewers', 'Edit reviewers')
  const searchLabel = t('auto.components.PullRequestPage.searchReviewers', 'Search reviewers')
  const [enteredLogin] = enteredReviewerLogins
  const enteredLabel =
    enteredReviewerLogins.length > 1
      ? t(
          'auto.components.PullRequestPage.requestEnteredReviewers',
          'Request {{count}} reviewers',
          {
            count: enteredReviewerLogins.length
          }
        )
      : enteredLogin &&
        t('auto.components.PullRequestPage.41d275d3ec', 'Request reviewer {{value0}}', {
          value0: enteredLogin
        })
  const disabled = submitting || !canRequestReview
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <Button
              ref={triggerRef}
              type="button"
              variant="ghost-muted-disclosure"
              size="icon-xs"
              className="pointer-coarse:size-10"
              disabled={!canRequestReview}
              aria-disabled={submitting || undefined}
              aria-label={editLabel}
            >
              {submitting ? (
                <LoadingSpinner className="size-3.5" />
              ) : (
                <Settings aria-hidden="true" className="size-3.5" />
              )}
            </Button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent>{editLabel}</TooltipContent>
      </Tooltip>
      <PopoverContent
        aria-label={editLabel}
        tone="menu"
        align="end"
        className="flex max-h-[min(26rem,var(--radix-popover-content-available-height))] w-[min(20rem,var(--radix-popover-content-available-width))] flex-col"
        onOpenAutoFocus={(event) => {
          if (reviewerInputRef.current) {
            reviewerInputRef.current.focus()
            event.preventDefault()
          }
        }}
      >
        <Command label={searchLabel} shouldFilter={false} surface="menu" className="min-h-0">
          <CommandInput
            ref={reviewerInputRef}
            variant="menu"
            value={reviewerInput}
            onValueChange={onInputChange}
            readOnly={disabled}
            placeholder={searchLabel}
          />
          <CommandList
            label={t('auto.components.PullRequestPage.00d3be6bcd', 'Reviewers')}
            className="min-h-0"
          >
            {candidates.map((reviewer) => {
              const login = reviewer.login.toLowerCase()
              const selected = selectedReviewerLogins.has(login)
              return (
                <CommandItem
                  key={login}
                  value={`reviewer:${login}`}
                  aria-label={
                    selected
                      ? t(
                          'auto.components.PullRequestPage.ae9a38fd4a',
                          'Remove reviewer {{value0}}',
                          {
                            value0: reviewer.login
                          }
                        )
                      : t(
                          'auto.components.PullRequestPage.41d275d3ec',
                          'Request reviewer {{value0}}',
                          {
                            value0: reviewer.login
                          }
                        )
                  }
                  selection="menu"
                  density="menu"
                  disabled={disabled}
                  className="min-h-8 cursor-pointer pointer-coarse:min-h-11"
                  onMouseDown={(event) => event.preventDefault()}
                  onSelect={() => onToggleReviewer(reviewer)}
                >
                  <span className="flex size-4 shrink-0 items-center justify-center">
                    {selected ? <Check aria-hidden="true" className="size-3.5" /> : null}
                  </span>
                  <GitHubUserAvatar
                    login={reviewer.login}
                    name={reviewer.name}
                    avatarUrl={reviewer.avatarUrl}
                    className="size-5"
                  />
                  <span className="min-w-0 wrap-anywhere">
                    <span className="font-medium">{reviewer.login}</span>
                    {reviewer.name ? (
                      <span className="ms-1 text-muted-foreground">{reviewer.name}</span>
                    ) : null}
                  </span>
                </CommandItem>
              )
            })}
            {enteredLabel ? (
              <CommandItem
                value="entered-reviewers"
                selection="menu"
                density="menu"
                disabled={disabled}
                className="min-h-8 cursor-pointer pointer-coarse:min-h-11"
                onMouseDown={(event) => event.preventDefault()}
                onSelect={onRequestEnteredReviewers}
              >
                <Plus aria-hidden="true" className="size-3.5" />
                <TextTooltip text={enteredLabel}>
                  <span className="min-w-0 truncate">{enteredLabel}</span>
                </TextTooltip>
              </CommandItem>
            ) : null}
          </CommandList>
          <div role="status" className="empty:hidden px-3 pb-2 text-xs text-muted-foreground">
            {reviewerMetadataLoading
              ? t('auto.components.PullRequestPage.acbd110867', 'Loading reviewers')
              : (reviewerMetadataError ??
                (candidates.length === 0 && !enteredLabel
                  ? t('auto.components.PullRequestPage.5ad00c7a0e', 'No matching reviewers.')
                  : null))}
          </div>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
