import { getTaskSourceCacheScope } from '../../../../../shared/work-items/task-source-context'
import React, { useCallback, useMemo, useState } from 'react'
import { useClearBodyPointerEvents } from '@/hooks/use-clear-body-pointer-events'
import {
  CircleDot,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft
} from 'lucide-react'
import { toast } from 'sonner'
import { useAppStore } from '@/store/index'
import { useAllWorktrees } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { findGithubPrWorkspaceAttachment } from '@/lib/work-items/github/github-work-item-workspace-attachment'
import { activateAndRevealWorktree } from '@/lib/workspace/activation/worktree-activation'
import { getWorktreeAttachmentLabel } from '@/lib/workspace/display/worktree-attachment-label'
import { useGitHubWorkItemLinkCopy } from '@/components/github/use-github-work-item-link-copy'
import { translate } from '@/i18n/i18n'
import { useTranslate } from '@/i18n/use-translate'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import type { PullRequestPageProps } from '../page-types'
import { GitHubWorkItemTargetContext } from '@/components/github-item-dialog/load-item-details/github-work-item-target-context'
import { ReadingTranslationProvider } from '@/components/github/reading-translation/ReadingTranslation'
import { useGitHubWorkItemDetails } from '@/components/github-item-dialog/load-item-details/use-github-work-item-details'
import { GHEditSection } from '../edit/section'
import { PullRequestPageHeader } from './header'
import { resolvePullRequestRepo } from '@/components/github/github-work-item-identity'
import { PullRequestPageTabs } from './tabs-shell'

export default function PullRequestPage(props: PullRequestPageProps): React.JSX.Element {
  const { workItem, sourceContext } = props
  const key = [
    props.repoId ?? workItem?.repoId,
    props.repoPath,
    workItem?.url,
    workItem?.type,
    workItem?.number,
    sourceContext ? getTaskSourceCacheScope(sourceContext) : ''
  ].join('\0')
  return <PullRequestPageItem key={key} {...props} />
}

function PullRequestPageItem({
  workItem,
  repoPath,
  repoId,
  sourceContext,
  initialTab,
  backLabel: backLabelOverride,
  projectOrigin,
  onUse,
  onReviewRequestsChange,
  onClose
}: PullRequestPageProps): React.JSX.Element {
  const t = useTranslate()
  const backLabel =
    backLabelOverride ?? t('auto.components.TaskPage.backToPullRequests', 'Pull requests')
  const workItemId = workItem?.id
  const [localState, setLocalState] = useState<GitHubWorkItem['state']>(workItem?.state ?? 'open')
  const [localLabels, setLocalLabels] = useState<string[]>(workItem?.labels ?? [])
  const workItemState = workItem?.state
  const workItemLabels = workItem?.labels
  const effectiveRepoId = repoId ?? workItem?.repoId ?? null
  const allWorktrees = useAllWorktrees()
  const attachedWorkspace = useMemo(
    () =>
      workItem?.type === 'pr'
        ? findGithubPrWorkspaceAttachment(
            allWorktrees,
            effectiveRepoId,
            workItem.number,
            workItem.url
          )
        : null,
    [allWorktrees, effectiveRepoId, workItem]
  )
  const attachedWorkspaceLabel = attachedWorkspace
    ? getWorktreeAttachmentLabel(attachedWorkspace)
    : null

  const {
    targetContext,
    translationAccountKey,
    tab,
    setTab,
    details,
    error,
    detailsLoaded,
    detailsPending,
    detailsCacheKey,
    appendOptimisticComment,
    canUseDetailsRepoContext,
    displayWorkItem,
    pendingViewedPaths,
    invalidateCurrentDetailsCache,
    handlePRFileViewedChange
  } = useGitHubWorkItemDetails({
    workItem,
    repoPath,
    effectiveRepoId,
    sourceContext,
    initialTab,
    projectOrigin,
    onReviewRequestsChange
  })

  const detailsState = details?.item.state
  // Sync lifted edit state during render so each refresh commits once instead of twice.
  const [syncedFrom, setSyncedFrom] = useState<{
    workItemId: typeof workItemId
    workItemState: typeof workItemState
    workItemLabels: typeof workItemLabels
    detailsState: typeof detailsState
  } | null>(null)
  const itemChanged = syncedFrom === null || syncedFrom.workItemId !== workItemId
  const workItemChanged =
    syncedFrom === null ||
    itemChanged ||
    syncedFrom.workItemState !== workItemState ||
    syncedFrom.workItemLabels !== workItemLabels
  const detailsChanged =
    syncedFrom === null || itemChanged || syncedFrom.detailsState !== detailsState
  if (workItemChanged || detailsChanged) {
    setSyncedFrom({ workItemId, workItemState, workItemLabels, detailsState })
    // Why: reset on item switch or when the same item gets an optimistic cache patch from the table.
    if (workItemChanged && workItemState && workItemLabels) {
      setLocalState(workItemState)
      setLocalLabels(workItemLabels)
    }
    // Why: post-write rereads land in details, not the workItem prop; follow a changed details state so actions and header show what the host has (even after a failed write).
    if (detailsChanged && detailsState) {
      setLocalState(detailsState)
    }
  }

  const handleUseWorkItem = useCallback((): void => {
    if (!workItem) {
      return
    }
    const targetRepoId = effectiveRepoId
    onUse(
      targetRepoId && targetRepoId !== workItem.repoId
        ? { ...workItem, repoId: targetRepoId }
        : workItem
    )
  }, [effectiveRepoId, onUse, workItem])

  const handleOpenOrUsePR = useCallback((): void => {
    if (!workItem) {
      return
    }
    const targetRepoId = effectiveRepoId
    const currentAttached = findGithubPrWorkspaceAttachment(
      useAppStore.getState().allWorktrees(),
      targetRepoId,
      workItem.number,
      workItem.url
    )
    if (!currentAttached) {
      handleUseWorkItem()
      return
    }

    const result = activateAndRevealWorktree(currentAttached.id, {
      navigationIntent: 'user-open'
    })
    if (result === false) {
      toast.error(
        translate(
          'auto.components.PullRequestPage.61bfc81ada',
          'Unable to open the workspace attached to this pull request.'
        )
      )
    }
  }, [effectiveRepoId, handleUseWorkItem, workItem])

  useClearBodyPointerEvents(workItem)

  const Icon =
    workItem?.type === 'pr'
      ? localState === 'merged'
        ? GitMerge
        : localState === 'closed'
          ? GitPullRequestClosed
          : localState === 'draft'
            ? GitPullRequestDraft
            : GitPullRequest
      : CircleDot
  const body = details?.body ?? ''
  const comments = details?.comments ?? []
  const files = details?.files ?? []
  const filesUnavailable = details?.filesUnavailable ?? false
  const checks = details?.checks ?? []
  const { linkCopied, setLinkCopyButtonRef, handleCopyWorkItemLink } = useGitHubWorkItemLinkCopy(
    workItem,
    {
      success: t('auto.components.PullRequestPage.992e799227', 'GitHub link copied'),
      failure: t('auto.components.PullRequestPage.e0b15c793f', 'Failed to copy GitHub link')
    }
  )

  const content = workItem ? (
    <div className="flex h-full min-h-0 flex-col">
      <PullRequestPageHeader
        workItem={workItem}
        displayWorkItem={displayWorkItem}
        backLabel={backLabel}
        onClose={onClose}
        linkCopied={linkCopied}
        setLinkCopyButtonRef={setLinkCopyButtonRef}
        onCopyLink={() => {
          void handleCopyWorkItemLink()
        }}
        hasAttachedWorkspace={attachedWorkspace !== null}
        attachedWorkspaceLabel={attachedWorkspaceLabel}
        localState={localState}
        Icon={Icon}
        onOpenOrUsePR={handleOpenOrUsePR}
        onUseWorkItem={handleUseWorkItem}
        repoPath={repoPath}
        repoId={effectiveRepoId}
        sourceContext={sourceContext}
        projectOrigin={projectOrigin}
        prRepo={resolvePullRequestRepo(workItem, projectOrigin)}
        canEditTitle={workItem.type === 'pr' && (canUseDetailsRepoContext || !!projectOrigin)}
        onMutated={invalidateCurrentDetailsCache}
      />

      {workItem.type === 'issue' && (canUseDetailsRepoContext || projectOrigin) && (
        <GHEditSection
          item={displayWorkItem ?? workItem}
          repoPath={repoPath}
          repoId={effectiveRepoId}
          sourceContext={sourceContext}
          projectOrigin={projectOrigin}
          localState={localState}
          localLabels={localLabels}
          onStateChange={setLocalState}
          onLabelsChange={setLocalLabels}
          onMutated={invalidateCurrentDetailsCache}
          assignees={details?.assignees ?? []}
          onUse={onUse}
        />
      )}

      <div className="min-h-0 flex-1">
        {error ? (
          <div className="px-4 py-6 text-[12px] text-destructive">{error}</div>
        ) : (
          <PullRequestPageTabs
            tab={tab}
            onTabChange={setTab}
            workItem={displayWorkItem ?? workItem}
            displayWorkItem={displayWorkItem}
            repoPath={repoPath}
            effectiveRepoId={effectiveRepoId}
            sourceContext={sourceContext}
            projectOrigin={projectOrigin}
            body={body}
            bodyImageUrls={details?.bodyImageUrls}
            comments={comments}
            files={files}
            filesUnavailable={filesUnavailable}
            checks={checks}
            // Why: includes the first commit before the read is marked pending, so tabs never paint empty copy early.
            loading={detailsPending}
            detailsLoaded={detailsLoaded}
            details={details}
            localState={localState}
            setLocalState={setLocalState}
            detailsCacheKey={detailsCacheKey}
            pendingViewedPaths={pendingViewedPaths}
            invalidateCurrentDetailsCache={invalidateCurrentDetailsCache}
            appendOptimisticComment={appendOptimisticComment}
            handlePRFileViewedChange={handlePRFileViewedChange}
            onReviewRequestsChange={onReviewRequestsChange}
          />
        )}
      </div>
    </div>
  ) : null

  return (
    <GitHubWorkItemTargetContext.Provider value={targetContext}>
      <ReadingTranslationProvider
        repository={targetContext?.resource.repository}
        scopeKey={detailsCacheKey}
        sourceContext={sourceContext}
        ownerTarget={targetContext?.target}
        accountKey={translationAccountKey}
      >
        <div className="flex h-full min-h-0 flex-col overflow-hidden bg-background">{content}</div>
      </ReadingTranslationProvider>
    </GitHubWorkItemTargetContext.Provider>
  )
}
