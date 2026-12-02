import { toast } from 'sonner'
import { runPullRequestDraftUpdate } from '@/components/github/github-pull-request-title-draft-mutations'
import { translate } from '@/i18n/i18n'
import type { GitHubRepositoryIdentity as GitHubOwnerRepo } from '../../../../../shared/github/repositories/repository-identity'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import type { TaskSourceContext } from '../../../../../shared/work-items/task-source-context'

export async function setPullRequestDraft(args: {
  canMutate: boolean
  draftPending: boolean
  draft: boolean
  item: GitHubWorkItem
  repoPath: string | null
  repoId: string | null
  sourceContext?: TaskSourceContext | null
  prRepo: GitHubOwnerRepo | null
  confirm: (options: {
    title: string
    description: string
    confirmLabel: string
  }) => Promise<boolean>
  setDraftPending: (value: boolean) => void
  applyStatePatch: (state: GitHubWorkItem['state']) => void
  onMutated: () => void
}): Promise<void> {
  if (!args.canMutate || args.draftPending) {
    return
  }
  if (args.draft) {
    const confirmed = await args.confirm({
      title: translate(
        'auto.components.PullRequestPage.convertToDraftTitle',
        'Convert pull request #{{number}} to draft?',
        { number: args.item.number }
      ),
      description: translate(
        'auto.components.PullRequestPage.convertToDraftDescription',
        'This will mark the pull request as a draft on GitHub.'
      ),
      confirmLabel: translate('auto.components.PullRequestPage.convertToDraft', 'Convert to draft')
    })
    if (!confirmed) {
      return
    }
  }
  args.setDraftPending(true)
  try {
    await runPullRequestDraftUpdate({
      repoPath: args.repoPath,
      repoId: args.repoId,
      sourceContext: args.sourceContext,
      number: args.item.number,
      prRepo: args.prRepo,
      draft: args.draft
    })
    args.applyStatePatch(args.draft ? 'draft' : 'open')
    toast.success(
      args.draft
        ? translate(
            'auto.components.PullRequestPage.pullRequestConvertedToDraft',
            'Pull request converted to draft'
          )
        : translate(
            'auto.components.PullRequestPage.pullRequestMarkedReady',
            'Pull request marked ready for review'
          )
    )
  } catch (err) {
    toast.error(
      err instanceof Error
        ? err.message
        : args.draft
          ? translate(
              'auto.components.PullRequestPage.convertToDraftFailed',
              'Failed to convert pull request to draft'
            )
          : translate(
              'auto.components.PullRequestPage.markReadyFailed',
              'Failed to mark pull request ready for review'
            )
    )
  } finally {
    args.setDraftPending(false)
    args.onMutated()
  }
}
