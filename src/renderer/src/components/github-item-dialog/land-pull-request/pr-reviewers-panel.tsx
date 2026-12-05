import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { LoaderCircle, Pencil } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useAppStore } from '@/store'
import { useRepoAssignees } from '@/lib/work-items/github/useGitHubRepoMetadata'
import { useRepoAssigneesBySlug } from '@/lib/work-items/github/useGitHubSlugMetadata'
import { getGitHubPRReviewerRows } from '../../../../../shared/github/pull-requests/pr-reviewer-display'
import {
  useGitHubPRReviewerDraft,
  useGitHubPRReviewerOptions
} from '@/components/github/github-pr-reviewer-picker-state'
import type { GitHubAssignableUser } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import { useTranslate } from '@/i18n/use-translate'
import { getGitHubRepoRoutingTarget } from '@/lib/work-items/github/github-source-runtime-context'
import { resolvePullRequestRepo } from '@/components/github/github-work-item-identity'
import { mergeReviewerSuggestions } from '@/components/github/work-item-state-presentation'
import type { GitHubItemDialogProjectOrigin } from '../load-item-details/github-item-dialog-types'
import { PRReviewersPickerList } from './pr-reviewers-picker-row'
import { PRReviewersRequestedList } from './pr-reviewers-requested-list'
import { removePRReviewers, requestPRReviewers } from './pr-reviewers-request-actions'

export function PRReviewersPanel({
  item,
  loading,
  repoPath,
  sourceContext,
  projectOrigin,
  onReviewersRequested,
  onMutated
}: {
  item: GitHubWorkItem
  loading: boolean
  repoPath: string | null
  sourceContext?: TaskSourceContext | null
  projectOrigin?: GitHubItemDialogProjectOrigin
  onReviewersRequested: (reviewRequests: GitHubAssignableUser[]) => void
  onMutated: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const {
    hasReviewerMetadata,
    localReviewRequests,
    open,
    reviewerInput,
    reviewerSeedUsers,
    setLocalReviewRequests,
    setOpen,
    setReviewerInput,
    setSubmitting,
    submitting
  } = useGitHubPRReviewerDraft(item)
  const patchWorkItem = useAppStore((s) => s.patchWorkItem)
  const ownerTarget = useAppStore(
    useShallow((s) => getGitHubRepoRoutingTarget(s, item.repoId ?? null, sourceContext))
  )
  const reviewerInputRef = useRef<HTMLInputElement | null>(null)
  const reviewerInputFocusFrameRef = useRef<number | null>(null)
  const reviewerPanelMountedRef = useRef(true)

  const cancelReviewerInputFocusFrame = useCallback((): void => {
    if (reviewerInputFocusFrameRef.current !== null) {
      cancelAnimationFrame(reviewerInputFocusFrameRef.current)
      reviewerInputFocusFrameRef.current = null
    }
  }, [])

  const scheduleReviewerInputFocus = useCallback((): void => {
    if (!reviewerPanelMountedRef.current) {
      return
    }
    cancelReviewerInputFocusFrame()
    reviewerInputFocusFrameRef.current = requestAnimationFrame(() => {
      reviewerInputFocusFrameRef.current = null
      reviewerInputRef.current?.focus()
    })
  }, [cancelReviewerInputFocusFrame])

  useEffect(() => {
    reviewerPanelMountedRef.current = true
    return () => {
      reviewerPanelMountedRef.current = false
      cancelReviewerInputFocusFrame()
    }
  }, [cancelReviewerInputFocusFrame])

  const reviewRepo = useMemo(
    () => resolvePullRequestRepo(item, projectOrigin),
    [item, projectOrigin]
  )
  const reviewerMetadataBySlug = useRepoAssigneesBySlug(
    open && reviewRepo ? reviewRepo.owner : null,
    open && reviewRepo ? reviewRepo.repo : null,
    reviewerSeedUsers.map((user) => user.login),
    ownerTarget,
    reviewRepo?.host
  )
  const reviewerMetadataByPath = useRepoAssignees(
    open && !reviewRepo ? repoPath : null,
    open && !reviewRepo ? item.repoId : null,
    { target: ownerTarget, ownerRepo: reviewRepo }
  )
  const reviewerMetadata = reviewRepo ? reviewerMetadataBySlug : reviewerMetadataByPath
  const {
    actionableReviewerRows,
    activeReviewerIndex,
    everyoneElseReviewerRows,
    filteredReviewerCandidates,
    reviewerCandidates,
    selectedReviewerLogins,
    setActiveReviewerIndex,
    suggestedReviewerRows
  } = useGitHubPRReviewerOptions({
    author: item.author,
    localReviewRequests,
    mergeSuggestions: mergeReviewerSuggestions,
    metadataUsers: reviewerMetadata.data,
    reviewerInput,
    reviewerSeedUsers
  })
  const displayItem = { ...item, reviewRequests: localReviewRequests }
  const reviewers = getGitHubPRReviewerRows(displayItem)
  const canRequestReview = !!repoPath || ownerTarget.kind === 'environment'

  const actionArgs = {
    submitting,
    selectedReviewerLogins,
    localReviewRequests,
    ownerTarget,
    repoPath,
    sourceContext,
    item,
    reviewRepo,
    reviewerPanelMountedRef,
    reviewerCandidates,
    setSubmitting,
    setLocalReviewRequests,
    setReviewerInput,
    patchWorkItem,
    onReviewersRequested,
    onMutated
  }

  const handleRequestReview = async (requestedLogins?: string[]): Promise<void> => {
    await requestPRReviewers({ ...actionArgs, requestedLogins, reviewerInput })
  }

  const handleRemoveReviewers = async (reviewersToRemove: string[]): Promise<void> => {
    await removePRReviewers({ ...actionArgs, reviewersToRemove })
  }

  const requestReviewer = async (reviewer: GitHubAssignableUser): Promise<void> => {
    await (selectedReviewerLogins.has(reviewer.login.toLowerCase())
      ? handleRemoveReviewers([reviewer.login])
      : handleRequestReview([reviewer.login]))
    scheduleReviewerInputFocus()
  }

  const handleReviewerPickerOpenChange = (nextOpen: boolean): void => {
    setOpen(nextOpen)
    if (nextOpen) {
      scheduleReviewerInputFocus()
      return
    }
    setReviewerInput('')
  }

  return (
    <section>
      <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.05em] text-muted-foreground">
        <span>{t('auto.components.GitHubItemDialog.dc8a092c57', 'Reviewers')}</span>
        <Popover open={open} onOpenChange={handleReviewerPickerOpenChange}>
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={submitting || !canRequestReview}
              aria-label={t('auto.components.GitHubItemDialog.934add88b6', 'Reviewer')}
              className="rounded p-0.5 text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-50"
            >
              {submitting ? (
                <LoaderCircle className="size-3 animate-spin" />
              ) : (
                <Pencil className="size-3" />
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent
            className="flex max-h-[420px] w-[330px] flex-col overflow-hidden rounded-md border-border/70 p-0"
            align="end"
            side="bottom"
            sideOffset={6}
            onOpenAutoFocus={(event) => {
              event.preventDefault()
            }}
          >
            <div className="border-b border-border/70 p-2">
              <Input
                ref={reviewerInputRef}
                value={reviewerInput}
                onChange={(event) => setReviewerInput(event.target.value)}
                disabled={submitting || !canRequestReview}
                placeholder={t(
                  'auto.components.GitHubItemDialog.bb42774171',
                  'Type or choose a user'
                )}
                aria-label={t('auto.components.GitHubItemDialog.934add88b6', 'Reviewer')}
                aria-expanded={open}
                aria-haspopup="listbox"
                className="h-8 min-w-0 cursor-text rounded-md border-border/50 bg-background text-xs"
                onKeyDown={(event) => {
                  if (event.key === 'ArrowDown' && actionableReviewerRows.length > 0) {
                    event.preventDefault()
                    setActiveReviewerIndex(
                      (current) => (current + 1) % actionableReviewerRows.length
                    )
                    return
                  }
                  if (event.key === 'ArrowUp' && actionableReviewerRows.length > 0) {
                    event.preventDefault()
                    setActiveReviewerIndex(
                      (current) =>
                        (current - 1 + actionableReviewerRows.length) %
                        actionableReviewerRows.length
                    )
                    return
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    const activeReviewer = actionableReviewerRows[activeReviewerIndex]
                    if (activeReviewer) {
                      void requestReviewer(activeReviewer)
                      return
                    }
                    void handleRequestReview()
                    return
                  }
                  if (event.key === 'Escape') {
                    event.preventDefault()
                    handleReviewerPickerOpenChange(false)
                  }
                }}
              />
            </div>
            <PRReviewersPickerList
              loading={reviewerMetadata.loading}
              error={reviewerMetadata.error}
              hasReviewerMetadata={hasReviewerMetadata}
              filteredReviewerCandidates={filteredReviewerCandidates}
              suggestedReviewerRows={suggestedReviewerRows}
              everyoneElseReviewerRows={everyoneElseReviewerRows}
              selectedReviewerLogins={selectedReviewerLogins}
              activeReviewerIndex={activeReviewerIndex}
              actionableReviewerRows={actionableReviewerRows}
              onHover={setActiveReviewerIndex}
              onFocus={setActiveReviewerIndex}
              onSelect={(reviewer) => {
                void requestReviewer(reviewer)
              }}
            />
          </PopoverContent>
        </Popover>
      </div>
      <PRReviewersRequestedList
        loading={loading}
        hasReviewerMetadata={hasReviewerMetadata}
        reviewers={reviewers}
        selectedReviewerLogins={selectedReviewerLogins}
        submitting={submitting}
        canRequestReview={canRequestReview}
        onRemoveReviewers={(reviewersToRemove) => {
          void handleRemoveReviewers(reviewersToRemove)
        }}
      />
    </section>
  )
}
