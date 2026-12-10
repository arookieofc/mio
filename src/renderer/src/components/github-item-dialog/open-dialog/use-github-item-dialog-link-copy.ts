import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import { useGitHubWorkItemLinkCopy } from '@/components/github/use-github-work-item-link-copy'
import { useTranslate } from '@/i18n/use-translate'

export function useGitHubItemDialogLinkCopy(workItem: GitHubWorkItem | null): {
  linkCopied: boolean
  setLinkCopyButtonRef: (node: HTMLButtonElement | null) => void
  handleCopyWorkItemLink: () => Promise<void>
} {
  const t = useTranslate()
  return useGitHubWorkItemLinkCopy(workItem, {
    success: t('auto.components.GitHubItemDialog.2e77dc2053', 'GitHub link copied'),
    failure: t('auto.components.GitHubItemDialog.5fea151559', 'Failed to copy GitHub link')
  })
}
