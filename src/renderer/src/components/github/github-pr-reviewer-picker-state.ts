import { useCallback, useMemo, useState, type KeyboardEvent } from 'react'
import type { GitHubAssignableUser } from '../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubWorkItem } from '../../../../shared/github/work-items/work-item-types'
import {
  filterGitHubPRReviewerCandidates,
  getGitHubPRReviewerQueryState
} from './github-pr-reviewer-candidate-filter'

export function handleGitHubPRReviewerPickerKeyDown(
  event: KeyboardEvent<HTMLInputElement>,
  {
    actionableReviewerRows,
    activeReviewerIndex,
    handleRequestReview,
    handleReviewerPickerOpenChange,
    requestReviewer,
    setActiveReviewerIndex
  }: {
    actionableReviewerRows: readonly GitHubAssignableUser[]
    activeReviewerIndex: number
    handleRequestReview: (requestedLogins?: string[]) => Promise<void>
    handleReviewerPickerOpenChange: (nextOpen: boolean) => void
    requestReviewer: (reviewer: GitHubAssignableUser) => Promise<void>
    setActiveReviewerIndex: (nextIndex: number | ((current: number) => number)) => void
  }
): void {
  if (event.key === 'ArrowDown' && actionableReviewerRows.length > 0) {
    event.preventDefault()
    setActiveReviewerIndex((current) => (current + 1) % actionableReviewerRows.length)
    return
  }
  if (event.key === 'ArrowUp' && actionableReviewerRows.length > 0) {
    event.preventDefault()
    setActiveReviewerIndex(
      (current) => (current - 1 + actionableReviewerRows.length) % actionableReviewerRows.length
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
}

export function useGitHubPRReviewerDraft(item: GitHubWorkItem) {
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

  // Why: reviewer edits are optimistic, but item switches/refetches must clear stale local requests before paint (a passive Effect leaves one stale frame).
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
      add({
        login: review.login,
        name: null,
        avatarUrl: review.avatarUrl ?? ''
      })
    }
    if (item.author) {
      add({ login: item.author, name: null, avatarUrl: '' })
    }
    return Array.from(byLogin.values())
  }, [item.author, item.latestReviews, localReviewRequests])

  const hasReviewerMetadata =
    item.reviewDecision !== undefined ||
    localReviewRequests.length > 0 ||
    item.reviewRequests !== undefined ||
    item.latestReviews !== undefined

  return {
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
  }
}

export function useGitHubPRReviewerOptions({
  author,
  localReviewRequests,
  mergeSuggestions,
  metadataUsers,
  reviewerInput,
  reviewerSeedUsers
}: {
  author: GitHubWorkItem['author']
  localReviewRequests: GitHubAssignableUser[]
  mergeSuggestions: (
    users: GitHubAssignableUser[],
    seedUsers: GitHubAssignableUser[]
  ) => GitHubAssignableUser[]
  metadataUsers: GitHubAssignableUser[]
  reviewerInput: string
  reviewerSeedUsers: GitHubAssignableUser[]
}) {
  const [activeReviewerCursor, setActiveReviewerCursor] = useState({
    resetKey: '',
    index: 0
  })
  const authorLogin = author?.toLowerCase() ?? null
  const reviewerCandidates = useMemo(
    () =>
      mergeSuggestions(metadataUsers, reviewerSeedUsers).filter(
        (user) => user.login.toLowerCase() !== authorLogin
      ),
    [authorLogin, mergeSuggestions, metadataUsers, reviewerSeedUsers]
  )
  const reviewerCandidatesByLogin = useMemo(
    () => new Map(reviewerCandidates.map((user) => [user.login.toLowerCase(), user])),
    [reviewerCandidates]
  )
  const selectedReviewerLogins = useMemo(
    () =>
      new Set(
        localReviewRequests.map((reviewer) => reviewer.login.trim().toLowerCase()).filter(Boolean)
      ),
    [localReviewRequests]
  )
  const reviewerQueryState = useMemo(
    () => getGitHubPRReviewerQueryState(reviewerInput),
    [reviewerInput]
  )
  const reviewerQuery = reviewerQueryState.query
  const filteredReviewerCandidates = useMemo(
    () =>
      filterGitHubPRReviewerCandidates({
        candidates: reviewerCandidates,
        queryState: reviewerQueryState
      }),
    [reviewerCandidates, reviewerQueryState]
  )
  const suggestedReviewerRows = useMemo(
    () =>
      reviewerQuery.length === 0 && !reviewerQueryState.isTooLarge
        ? reviewerSeedUsers
            .filter((user) => !selectedReviewerLogins.has(user.login.toLowerCase()))
            .filter((user) => user.login.toLowerCase() !== authorLogin)
            .map((user) => reviewerCandidatesByLogin.get(user.login.toLowerCase()) ?? user)
            .slice(0, 1)
        : [],
    [
      authorLogin,
      reviewerCandidatesByLogin,
      reviewerQuery.length,
      reviewerQueryState.isTooLarge,
      reviewerSeedUsers,
      selectedReviewerLogins
    ]
  )
  const everyoneElseReviewerRows = useMemo(() => {
    const suggestedLogins = new Set(suggestedReviewerRows.map((user) => user.login.toLowerCase()))
    return filteredReviewerCandidates.filter(
      (user) => !suggestedLogins.has(user.login.toLowerCase())
    )
  }, [filteredReviewerCandidates, suggestedReviewerRows])
  const actionableReviewerRows = useMemo(
    () => [...suggestedReviewerRows, ...everyoneElseReviewerRows],
    [everyoneElseReviewerRows, suggestedReviewerRows]
  )

  const reviewerCursorResetKey = `${reviewerQuery}\u0000${actionableReviewerRows.length}`
  if (activeReviewerCursor.resetKey !== reviewerCursorResetKey) {
    setActiveReviewerCursor({ resetKey: reviewerCursorResetKey, index: 0 })
  }
  const activeReviewerIndex =
    activeReviewerCursor.resetKey === reviewerCursorResetKey ? activeReviewerCursor.index : 0
  const setActiveReviewerIndex = useCallback(
    (nextIndex: number | ((current: number) => number)): void => {
      setActiveReviewerCursor((current) => {
        const currentIndex = current.resetKey === reviewerCursorResetKey ? current.index : 0
        return {
          resetKey: reviewerCursorResetKey,
          index: typeof nextIndex === 'function' ? nextIndex(currentIndex) : nextIndex
        }
      })
    },
    [reviewerCursorResetKey]
  )

  return {
    actionableReviewerRows,
    activeReviewerIndex,
    everyoneElseReviewerRows,
    filteredReviewerCandidates,
    reviewerCandidates,
    selectedReviewerLogins,
    setActiveReviewerIndex,
    suggestedReviewerRows
  }
}
