import React from 'react'
import { GitPullRequest } from 'lucide-react'
import { getReviewStateIcon } from '@/components/github/review-state-presentation'
import { PullRequestPageHeader } from '@/components/pull-request-page/page/header'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import {
  useGitHubItemTargetIdentity,
  useGitHubWorkItemTarget
} from '../load-item-details/github-work-item-target-context'
import {
  subscribeWorkItemDetailsCache,
  workItemDetailsCache
} from '../load-item-details/work-item-details-cache'
import { getAcceptedWorkItemDetails } from '../load-item-details/work-item-details-fetch-settle'

export function GitHubItemDialogPRHeader({
  workItem,
  backLabel,
  onClose,
  localState,
  issueAttachedWorkspaceLabel,
  effectiveRepoId,
  repoPath,
  onUse,
  linkCopied,
  setLinkCopyButtonRef,
  handleCopyWorkItemLink
}: {
  workItem: GitHubWorkItem
  backLabel: string
  onClose: () => void
  localState: GitHubWorkItem['state']
  issueAttachedWorkspaceLabel: string | null
  effectiveRepoId: string | null
  repoPath: string | null
  onUse: (item: GitHubWorkItem) => void
  linkCopied: boolean
  setLinkCopyButtonRef: (node: HTMLButtonElement | null) => void
  handleCopyWorkItemLink: () => Promise<void>
}): React.JSX.Element {
  const target = useGitHubWorkItemTarget()
  const { detailsCacheKey, resource } = useGitHubItemTargetIdentity({
    workItem,
    repoPath,
    effectiveRepoId,
    sourceContext: target?.sourceContext,
    projectOrigin: target?.resource.repository
  })
  // Project rows omit refs and author until the drawer's detail read settles.
  const cachedEntry = React.useSyncExternalStore(subscribeWorkItemDetailsCache, () =>
    detailsCacheKey ? workItemDetailsCache.get(detailsCacheKey) : undefined
  )
  const detailItem = getAcceptedWorkItemDetails({ cachedEntry, resource, workItem, opt: [] })?.item
  const displayWorkItem = detailItem ? { ...workItem, ...detailItem, url: workItem.url } : null
  const startWorkspace = () => onUse(workItem)

  return (
    <PullRequestPageHeader
      workItem={workItem}
      displayWorkItem={displayWorkItem}
      backLabel={backLabel}
      onClose={onClose}
      linkCopied={linkCopied}
      setLinkCopyButtonRef={setLinkCopyButtonRef}
      onCopyLink={() => void handleCopyWorkItemLink()}
      hasAttachedWorkspace={false}
      attachedWorkspaceLabel={issueAttachedWorkspaceLabel}
      localState={localState}
      Icon={getReviewStateIcon(localState) ?? GitPullRequest}
      onOpenOrUsePR={startWorkspace}
      onUseWorkItem={startWorkspace}
      repoPath={repoPath}
      repoId={effectiveRepoId}
      sourceContext={target?.sourceContext}
      prRepo={resource?.repository ?? null}
      canEditTitle={false}
      onMutated={() => {}}
    />
  )
}
