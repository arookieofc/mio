import { toast } from 'sonner'
import { notifyWorkItemDetailsMutation } from '@/components/github/github-work-item-comment-mutations'
import { buildRequestedReviewUsers } from '@/components/github/work-item-state-presentation'
import { codeHostErrorText } from '@/lib/source-control/remote/code-host-error-copy'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { GitHubAssignableUser } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubRepositoryIdentity } from '../../../../../shared/github/repositories/repository-identity'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'
import { runGitHubReviewerMutation } from './github-reviewer-mutation'

export type GitHubReviewerActionArgs = {
  selectedReviewerLogins: Set<string>
  localReviewRequests: GitHubAssignableUser[]
  ownerTarget: RuntimeClientTarget
  repoPath: string | null
  sourceContext?: TaskSourceContext | null
  item: GitHubWorkItem
  reviewRepo: GitHubRepositoryIdentity | null
  reviewerPanelMountedRef: { current: boolean }
  reviewerCandidates: GitHubAssignableUser[]
  submittingRef?: { current: boolean }
  setSubmitting: (value: boolean) => void
  setLocalReviewRequests: (value: GitHubAssignableUser[]) => void
  setReviewerInput: (value: string) => void
  patchWorkItem: (
    id: string,
    patch: { reviewRequests: GitHubAssignableUser[] },
    repoId: string | undefined,
    options: { sourceContext?: TaskSourceContext | null }
  ) => void
  onReviewersRequested: (reviewRequests: GitHubAssignableUser[]) => void
  onMutated: () => void
}

type WorkflowArgs = GitHubReviewerActionArgs & {
  action: 'request' | 'remove'
  logins: string[]
  getFailureMessage: () => string
  getSuccessMessage: () => string
  onSuccess?: () => void
  onError?: (error: unknown) => void
}

export async function runGitHubReviewerActionWorkflow(args: WorkflowArgs): Promise<void> {
  const { action, item, logins, ownerTarget: target } = args
  if (args.submittingRef) {
    args.submittingRef.current = true
  }
  args.setSubmitting(true)
  try {
    const result = await runGitHubReviewerMutation({
      action,
      target,
      repoPath: args.repoPath ?? '',
      repoId: item.repoId,
      sourceContext: args.sourceContext,
      prNumber: item.number,
      reviewers: logins,
      reviewRepo: args.reviewRepo
    })
    if (!args.reviewerPanelMountedRef.current) {
      return
    }
    if (!result.ok) {
      toast.error(codeHostErrorText(result) ?? args.getFailureMessage())
      return
    }
    let nextReviewRequests: GitHubAssignableUser[]
    if (action === 'request') {
      nextReviewRequests = buildRequestedReviewUsers(
        logins,
        args.reviewerCandidates,
        args.localReviewRequests
      )
    } else {
      const removed = new Set(logins.map((login) => login.toLowerCase()))
      nextReviewRequests = args.localReviewRequests.filter(
        (reviewer) => !removed.has(reviewer.login.toLowerCase())
      )
    }
    args.setLocalReviewRequests(nextReviewRequests)
    args.patchWorkItem(item.id, { reviewRequests: nextReviewRequests }, item.repoId, {
      sourceContext: args.sourceContext
    })
    args.onReviewersRequested(nextReviewRequests)
    if (target.kind === 'environment') {
      notifyWorkItemDetailsMutation(
        {
          repoPath: args.repoPath ?? '',
          repoId: item.repoId,
          sourceContext: args.sourceContext,
          type: 'pr',
          number: item.number
        },
        { local: false }
      )
    }
    args.setReviewerInput('')
    args.onSuccess?.()
    toast.success(args.getSuccessMessage())
  } catch (error) {
    args.onError?.(error)
    if (args.reviewerPanelMountedRef.current) {
      toast.error(args.getFailureMessage())
    }
  } finally {
    if (args.submittingRef) {
      args.submittingRef.current = false
    }
    if (args.reviewerPanelMountedRef.current) {
      args.setSubmitting(false)
    }
    // Why: a failed response doesn't prove the host kept the old reviewers; reread every attempted write.
    args.onMutated()
  }
}
