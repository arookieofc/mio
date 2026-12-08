import { useCallback, useEffect } from 'react'
import { useHostedReviewComposerFields } from '../../hosted-review/creation/use-hosted-review-composer-fields'
import {
  checksPanelAsyncResultKey,
  checksPanelHostedReviewAsyncResultKey,
  shouldCommitChecksPanelAsyncResult
} from '../refresh/checks-panel-async-result-key'
import type { ChecksPanelContextState } from '../review-state/use-checks-panel-context-state'
import type { ChecksPanelReviewState } from '../review-state/use-checks-panel-review-state'
import type { ChecksPanelControllerState } from '../panel/use-checks-panel-controller-state'
import type { ChecksPanelGenerationState } from './use-checks-panel-generation'
import {
  checksPanelReviewStableKey,
  clearPendingPRCommentAiAck
} from '../comments/pr-comments-ai-launch-ack'

type ChecksPanelComposerStateInput = Pick<
  ChecksPanelContextState,
  'activeGitLabReview' | 'hostedReviewCacheKey' | 'pr' | 'prCacheKey' | 'prNumber'
> &
  Pick<
    ChecksPanelReviewState,
    | 'activePullRequestGenerationKey'
    | 'activePullRequestGenerationRecord'
    | 'activePullRequestGenerationSeedRestoreKey'
    | 'createComposerOpen'
    | 'hostedReviewCreateProvider'
    | 'hostedReviewCreation'
    | 'prCreationDefaults'
    | 'sourceControlAiActionsVisible'
  > &
  Pick<
    ChecksPanelControllerState,
    | 'activeWorktree'
    | 'activeWorktreeId'
    | 'activeWorktreePath'
    | 'agentComposerState'
    | 'asyncResultKeyRef'
    | 'branch'
    | 'fetchHostedReviewForBranch'
    | 'isCreatingPr'
    | 'repo'
    | 'setAgentComposerState'
    | 'setCreatePrError'
    | 'ownerSettings'
    | 'ownerTarget'
    | 'pendingCommentResolutionRef'
    | 'claimedCommentResolutionRef'
    | 'commentResolutionLaunchAcceptedRef'
    | 'updatePullRequestGenerationRecord'
  > &
  Pick<
    ChecksPanelGenerationState,
    | 'handleCancelGeneratePullRequestFieldsForActive'
    | 'handleGeneratePullRequestFieldsForActive'
    | 'handlePullRequestGenerationSeedRestored'
  >

export function useChecksPanelComposerState(model: ChecksPanelComposerStateInput) {
  const {
    activeGitLabReview,
    activePullRequestGenerationKey,
    activePullRequestGenerationRecord,
    activePullRequestGenerationSeedRestoreKey,
    activeWorktreeId,
    activeWorktree,
    activeWorktreePath,
    agentComposerState,
    asyncResultKeyRef,
    branch,
    createComposerOpen,
    fetchHostedReviewForBranch,
    handleCancelGeneratePullRequestFieldsForActive,
    handleGeneratePullRequestFieldsForActive,
    handlePullRequestGenerationSeedRestored,
    hostedReviewCacheKey,
    hostedReviewCreateProvider,
    hostedReviewCreation,
    isCreatingPr,
    pr,
    prCacheKey,
    prCreationDefaults,
    prNumber,
    repo,
    setAgentComposerState,
    setCreatePrError,
    sourceControlAiActionsVisible,
    ownerSettings,
    ownerTarget,
    pendingCommentResolutionRef,
    claimedCommentResolutionRef,
    commentResolutionLaunchAcceptedRef,
    updatePullRequestGenerationRecord
  } = model
  const composer = useHostedReviewComposerFields({
    activePullRequestGenerationKey,
    activePullRequestGenerationRecord,
    updatePullRequestGenerationRecord,
    fields: {
      open: createComposerOpen,
      repoId: repo?.id ?? '',
      worktreeId: activeWorktreeId,
      worktreePath: activeWorktreePath ?? '',
      branch,
      workspace: activeWorktree,
      eligibility: hostedReviewCreation,
      repo,
      settings: ownerSettings,
      target: ownerTarget,
      submitting: isCreatingPr,
      prCreationDefaults,
      sourceControlAiActionsVisible,
      retainDraftWhenClosed: true,
      generation: {
        seedRestoreKey: activePullRequestGenerationSeedRestoreKey,
        onSeedRestored: handlePullRequestGenerationSeedRestored,
        onGenerate: handleGeneratePullRequestFieldsForActive,
        onCancelGenerate: handleCancelGeneratePullRequestFieldsForActive
      }
    },
    stackParent: {
      enabled: hostedReviewCreateProvider === 'github',
      repoPath: repo?.path ?? '',
      repoId: repo?.id ?? null,
      head: branch,
      fetchHostedReviewForBranch
    }
  })
  const { setPrBase, setPrTitle } = composer
  const handlePrBaseChange = useCallback(
    (value: string): void => {
      setCreatePrError(null)
      setPrBase(value)
    },
    [setPrBase, setCreatePrError]
  )
  const handlePrTitleChange = useCallback(
    (value: string): void => {
      setCreatePrError(null)
      setPrTitle(value)
    },
    [setPrTitle, setCreatePrError]
  )
  const stateRequestKey =
    repo && branch
      ? activeGitLabReview
        ? checksPanelHostedReviewAsyncResultKey(
            hostedReviewCacheKey,
            branch,
            activeGitLabReview.provider,
            activeGitLabReview.number,
            activeGitLabReview.headSha
          )
        : checksPanelAsyncResultKey(prCacheKey, branch, prNumber, pr?.prRepo, pr?.headSha)
      : ''
  asyncResultKeyRef.current = stateRequestKey

  const isCurrentAsyncResult = useCallback(
    (requestKey: string) =>
      shouldCommitChecksPanelAsyncResult(asyncResultKeyRef.current, requestKey),
    [asyncResultKeyRef]
  )
  useEffect(() => {
    // Ignore headSha because the PR head can move while the agent starts.
    if (
      agentComposerState?.commentResolution &&
      checksPanelReviewStableKey(agentComposerState.commentResolution.reviewContextKey) !==
        checksPanelReviewStableKey(stateRequestKey)
    ) {
      setAgentComposerState(null)
      if (!commentResolutionLaunchAcceptedRef.current) {
        pendingCommentResolutionRef.current = null
        claimedCommentResolutionRef.current = null
        clearPendingPRCommentAiAck()
      }
    }
  }, [
    agentComposerState?.commentResolution,
    stateRequestKey,
    claimedCommentResolutionRef,
    pendingCommentResolutionRef,
    setAgentComposerState,
    commentResolutionLaunchAcceptedRef
  ])
  return {
    ...composer,
    handlePrBaseChange,
    handlePrTitleChange,
    stateRequestKey,
    isCurrentAsyncResult
  }
}

export type ChecksPanelComposerState = ReturnType<typeof useChecksPanelComposerState>
