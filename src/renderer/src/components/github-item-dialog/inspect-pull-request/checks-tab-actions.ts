import { toast } from 'sonner'
import { startFixChecksAgent } from '@/lib/source-control/checks/fix-checks-agent-launch'
import { buildFixBrokenChecksPrompt } from '../../../../../shared/source-control/checks/pr-checks-fix-prompt'
import type { PRCheckDetail } from '../../../../../shared/github/checks/check-types'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import { translate } from '@/i18n/i18n'

export async function fixBrokenGitHubChecks({
  item,
  repoId,
  fixingChecks,
  failedChecksLength,
  list,
  setFixingChecks
}: {
  item: GitHubWorkItem
  repoId: string | null
  fixingChecks: boolean
  failedChecksLength: number
  list: PRCheckDetail[]
  setFixingChecks: (value: boolean) => void
}): Promise<void> {
  const targetRepoId = repoId ?? item.repoId
  if (!targetRepoId || fixingChecks) {
    return
  }
  if (failedChecksLength === 0) {
    toast.message(
      translate('auto.components.GitHubItemDialog.1690fd7f4a', 'No broken checks to fix.')
    )
    return
  }

  const basePrompt = buildFixBrokenChecksPrompt({
    reviewKind: 'PR',
    reviewNumber: item.number,
    reviewTitle: item.title,
    reviewUrl: item.url,
    checks: list
  })
  setFixingChecks(true)
  try {
    const started = await startFixChecksAgent({
      item,
      repoId: targetRepoId,
      basePrompt,
      launchSource: 'task_page',
      telemetrySource: 'sidebar',
      openModalFallback: () => {
        toast.error(
          translate(
            'auto.components.GitHubItemDialog.06482d6190',
            'Unable to create a fix workspace automatically.'
          )
        )
      }
    })
    if (started) {
      toast.success(
        translate(
          'auto.components.GitHubItemDialog.28986b3747',
          'Started an AI agent for the broken checks.'
        )
      )
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('Failed to start fix checks agent', err)
    toast.error(
      translate(
        'auto.components.GitHubItemDialog.03e542fcfe',
        'Failed to start an AI agent for the broken checks: {{value0}}',
        { value0: message }
      )
    )
  } finally {
    setFixingChecks(false)
  }
}
