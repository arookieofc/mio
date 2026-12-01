import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import { useRepoAssignees } from '@/lib/work-items/github/useGitHubRepoMetadata'
import { useRepoAssigneesBySlug } from '@/lib/work-items/github/useGitHubSlugMetadata'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { GitHubAssignableUser } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import { getGitHubRepoRoutingTarget } from '@/lib/work-items/github/github-source-runtime-context'
import { resolvePullRequestRepo } from '@/components/github/github-work-item-identity'
import {
  getGitHubPRReviewerRows,
  normalizeGitHubReviewerLogins,
  parseGitHubReviewerInputLogins
} from '../../../../../shared/github/pull-requests/pr-reviewer-display'
import { mergeReviewerSuggestions } from '@/components/github/work-item-state-presentation'
import {
  filterGitHubPRReviewerCandidates,
  getGitHubPRReviewerQueryState
} from '@/components/github/github-pr-reviewer-candidate-filter'
import { useTranslate } from '@/i18n/use-translate'
import type { PullRequestPageProjectOrigin } from '../page-types'
import { createReviewerRequestActions } from './request-actions'
import { ReviewerPicker } from './picker'
import { ReviewerRequestedList } from './requested-list'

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
  projectOrigin?: PullRequestPageProjectOrigin
  onReviewersRequested: (reviewRequests: GitHubAssignableUser[]) => void
  onMutated: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const headingId = useId()
  const [open, setOpen] = useState(false)
  const [reviewerInput, setReviewerInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [localReviewRequests, setLocalReviewRequests] = useState<GitHubAssignableUser[]>(
    () => item.reviewRequests ?? []
  )
  const [reviewRequestsSource, setReviewRequestsSource] = useState(() => ({
    itemId: item.id,
    repoId: item.repoId,
    reviewRequests: item.reviewRequests
  }))
  const patchWorkItem = useAppStore((s) => s.patchWorkItem)
  const ownerTarget = useAppStore(
    useShallow((s) => getGitHubRepoRoutingTarget(s, item.repoId ?? null, sourceContext))
  )
  const submittingRef = useRef(false)
  const reviewerPickerOpenRef = useRef(false)
  const reviewerPickerTriggerRef = useRef<HTMLButtonElement | null>(null)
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
    if (!reviewerPanelMountedRef.current || !reviewerPickerOpenRef.current) {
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

  // Why: clear stale optimistic review requests before paint on item switch/refetch (a passive Effect leaves one stale render).
  if (
    reviewRequestsSource.itemId !== item.id ||
    reviewRequestsSource.repoId !== item.repoId ||
    reviewRequestsSource.reviewRequests !== item.reviewRequests
  ) {
    setReviewRequestsSource({
      itemId: item.id,
      repoId: item.repoId,
      reviewRequests: item.reviewRequests
    })
    setLocalReviewRequests(item.reviewRequests ?? [])
  }

  const reviewerSeedUsers = useMemo<GitHubAssignableUser[]>(() => {
    const byLogin = new Map<string, GitHubAssignableUser>()
    const add = (user: GitHubAssignableUser): void => {
      if (!user.login) {
        return
      }
      byLogin.set(user.login.toLowerCase(), user)
    }
    for (const user of localReviewRequests) {
      add(user)
    }
    for (const review of item.latestReviews ?? []) {
      if (!byLogin.has(review.login.toLowerCase())) {
        add({ login: review.login, name: null, avatarUrl: review.avatarUrl ?? '' })
      }
    }
    return Array.from(byLogin.values())
  }, [item.latestReviews, localReviewRequests])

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
    { target: ownerTarget }
  )
  const reviewerMetadata = reviewRepo ? reviewerMetadataBySlug : reviewerMetadataByPath
  const reviewers = getGitHubPRReviewerRows({
    reviewRequests: localReviewRequests,
    latestReviews: item.latestReviews
  })
  const authorLogin = item.author?.trim().toLowerCase() ?? null
  const reviewerCandidates = useMemo(
    () =>
      mergeReviewerSuggestions(reviewerMetadata.data, reviewerSeedUsers).filter(
        (user) => user.login.toLowerCase() !== authorLogin
      ),
    [authorLogin, reviewerMetadata.data, reviewerSeedUsers]
  )
  const selectedReviewerLogins = useMemo(
    () =>
      new Set(
        localReviewRequests.map((reviewer) => reviewer.login.trim().toLowerCase()).filter(Boolean)
      ),
    [localReviewRequests]
  )
  const filteredReviewerCandidates = useMemo(() => {
    const queryState = getGitHubPRReviewerQueryState(reviewerInput)
    const candidates = filterGitHubPRReviewerCandidates({
      candidates: reviewerCandidates,
      queryState
    })
    if (queryState.query || selectedReviewerLogins.size === 0) {
      return candidates
    }
    return candidates.sort(
      (a, b) =>
        Number(selectedReviewerLogins.has(b.login.toLowerCase())) -
        Number(selectedReviewerLogins.has(a.login.toLowerCase()))
    )
  }, [reviewerCandidates, reviewerInput, selectedReviewerLogins])
  const enteredReviewerLogins = useMemo(
    () =>
      filteredReviewerCandidates.length === 0
        ? normalizeGitHubReviewerLogins(
            parseGitHubReviewerInputLogins(reviewerInput),
            selectedReviewerLogins
          ).filter((login) => login.toLowerCase() !== authorLogin)
        : [],
    [authorLogin, filteredReviewerCandidates.length, reviewerInput, selectedReviewerLogins]
  )

  const hasReviewRequests = item.reviewRequests !== undefined
  const hasReviewerMetadata = hasReviewRequests && item.latestReviews !== undefined
  const canRequestReview = !!repoPath || ownerTarget.kind === 'environment'
  const canReRequestReview =
    canRequestReview && hasReviewRequests && (item.state === 'open' || item.state === 'draft')

  const { handleRequestReview, handleRemoveReviewers, requestReviewer } =
    createReviewerRequestActions({
      submittingRef,
      setSubmitting,
      reviewerInput,
      setReviewerInput,
      selectedReviewerLogins,
      localReviewRequests,
      setLocalReviewRequests,
      ownerTarget,
      repoPath,
      sourceContext,
      item,
      reviewRepo,
      reviewerPanelMountedRef,
      reviewerCandidates,
      patchWorkItem,
      onReviewersRequested,
      onMutated,
      scheduleReviewerInputFocus
    })

  const handleReviewerPickerOpenChange = (nextOpen: boolean): void => {
    if (nextOpen && submittingRef.current) {
      return
    }
    reviewerPickerOpenRef.current = nextOpen
    setOpen(nextOpen)
    if (!nextOpen) {
      cancelReviewerInputFocusFrame()
      setReviewerInput('')
    }
  }

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-1 flex min-h-6 items-center justify-between gap-2">
        <h2
          id={headingId}
          className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase"
        >
          {t('auto.components.PullRequestPage.00d3be6bcd', 'Reviewers')}
        </h2>
        <ReviewerPicker
          open={open}
          submitting={submitting}
          canRequestReview={canRequestReview}
          triggerRef={reviewerPickerTriggerRef}
          reviewerInput={reviewerInput}
          reviewerInputRef={reviewerInputRef}
          reviewerMetadataLoading={reviewerMetadata.loading}
          reviewerMetadataError={reviewerMetadata.error}
          candidates={filteredReviewerCandidates}
          enteredReviewerLogins={enteredReviewerLogins}
          selectedReviewerLogins={selectedReviewerLogins}
          onOpenChange={handleReviewerPickerOpenChange}
          onInputChange={setReviewerInput}
          onToggleReviewer={(reviewer) => {
            void requestReviewer(reviewer)
          }}
          onRequestEnteredReviewers={() => {
            void handleRequestReview(enteredReviewerLogins)
          }}
        />
      </div>
      <ReviewerRequestedList
        reviewers={reviewers}
        loading={loading}
        hasReviewerMetadata={hasReviewerMetadata}
        authorLogin={authorLogin}
        submitting={submitting}
        canRequestReview={canRequestReview}
        canReRequestReview={canReRequestReview}
        onRemove={(login) => {
          reviewerPickerTriggerRef.current?.focus()
          void handleRemoveReviewers([login])
        }}
        onRequestAgain={(login) => {
          void handleRequestReview([login])
        }}
      />
    </section>
  )
}
