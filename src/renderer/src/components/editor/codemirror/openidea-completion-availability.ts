import { toast } from 'sonner'
import { translate } from '@/i18n/i18n'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { openWorkspaceTools } from '../tools/open-workspace-tools'
import type { OpenIdeaRoute } from './openidea-editor-route'

export function showCompletionUnavailable(
  route: OpenIdeaRoute,
  worktreeId: string | undefined,
  language: string
): void {
  if (!worktreeId) {
    return
  }
  const host =
    route.target.kind === 'environment'
      ? toRuntimeExecutionHostId(route.target.environmentId)
      : 'local'
  toast.info(
    translate(
      'ideDocument.completionUnavailable',
      'Language completion is unavailable for this file.'
    ),
    {
      id: 'ide-completion-unavailable',
      action: {
        label: translate('ideTools.servers', 'Language servers'),
        onClick: () =>
          openWorkspaceTools(worktreeId, host, 'languageServer', language, route.pairingRevision)
      }
    }
  )
}
