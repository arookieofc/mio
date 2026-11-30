import React from 'react'
import type { PRCheckDetail } from '../../../../../shared/github/checks/check-types'
import type { GitHubAssignableUser } from '../../../../../shared/github/pull-requests/pull-request-types'
import type {
  GitHubWorkItem,
  GitHubWorkItemDetails
} from '../../../../../shared/github/work-items/work-item-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import type { PullRequestPageProjectOrigin } from '../page-types'
import { PRActionsPanel } from '../actions/panel'
import { PRAssigneesPanel } from '@/components/github/PRAssigneesPanel'
import { PRReviewersPanel } from '../reviewers/panel'
import { ChecksTab } from '../checks/tab'

export function ConversationRightPanel({
  item,
  repoPath,
  sourceContext,
  projectOrigin,
  headSha,
  checks,
  loading,
  detailsLoaded,
  localState,
  onStateChange,
  onMutated,
  onChecksUpdated,
  onReviewersRequested
}: {
  item: GitHubWorkItem
  repoPath: string | null
  sourceContext?: TaskSourceContext | null
  projectOrigin: PullRequestPageProjectOrigin | undefined
  headSha: string | undefined
  checks: GitHubWorkItemDetails['checks']
  loading: boolean
  detailsLoaded: boolean
  localState: GitHubWorkItem['state']
  onStateChange: (state: GitHubWorkItem['state']) => void
  onMutated: () => void
  onChecksUpdated: (checks: PRCheckDetail[]) => void
  onReviewersRequested: (reviewRequests: GitHubAssignableUser[]) => void
}): React.JSX.Element {
  return (
    <div className="flex h-fit flex-col gap-5 xl:sticky xl:top-4">
      <PRActionsPanel
        item={item}
        headSha={headSha}
        repoPath={repoPath}
        repoId={item.repoId}
        sourceContext={sourceContext}
        projectOrigin={projectOrigin}
        localState={localState}
        onStateChange={onStateChange}
        onMutated={onMutated}
      />
      <PRAssigneesPanel
        item={item}
        repoPath={repoPath}
        projectOrigin={projectOrigin}
        sourceContext={sourceContext}
        onMutated={onMutated}
      />
      <PRReviewersPanel
        item={item}
        loading={loading}
        repoPath={repoPath}
        sourceContext={sourceContext}
        projectOrigin={projectOrigin}
        onReviewersRequested={onReviewersRequested}
        onMutated={onMutated}
      />
      <aside className="overflow-hidden rounded-lg border border-border/50 bg-card shadow-xs">
        <ChecksTab
          item={item}
          repoPath={repoPath}
          repoId={item.repoId}
          sourceContext={sourceContext}
          headSha={headSha}
          checks={checks}
          loading={loading || !detailsLoaded}
          onChecksUpdated={onChecksUpdated}
        />
      </aside>
    </div>
  )
}
