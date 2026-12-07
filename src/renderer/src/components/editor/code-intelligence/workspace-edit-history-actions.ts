import { toast } from 'sonner'
import { translate as t } from '@/i18n/i18n'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import {
  restoreWorkspaceEditHistory,
  useWorkspaceEditHistory,
  workspaceEditHistoryScope,
  workspaceEditHistoryEntry
} from '@/store/code-intelligence/workspace-edit-history'

export function currentWorkspaceEditHistoryScope(
  worktreeId: string | null | undefined,
  root: string,
  environmentId?: string | null
) {
  const revision = environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
  if (!worktreeId || !root || (environmentId && revision === undefined)) {
    return null
  }
  return workspaceEditHistoryScope(worktreeId, root, environmentId, revision)
}

export function useWorkspaceEditHistoryActions(scope: string | null) {
  const hasUndo = useWorkspaceEditHistory(({ entries }) =>
    Boolean(scope && workspaceEditHistoryEntry(entries, scope, 'undo'))
  )
  const hasRedo = useWorkspaceEditHistory(({ entries }) =>
    Boolean(scope && workspaceEditHistoryEntry(entries, scope, 'redo'))
  )
  return { hasUndo, hasRedo }
}

export function runWorkspaceEditHistoryAction(
  scope: string,
  direction: 'undo' | 'redo',
  ticket?: string
) {
  void restoreWorkspaceEditHistory(scope, direction, ticket).then(
    () =>
      toast.success(
        direction === 'undo'
          ? t('ideFix.undone', 'Edit undone.')
          : t('ideFix.redone', 'Workspace edit reapplied.')
      ),
    (error: unknown) => toast.error(error instanceof Error ? error.message : String(error))
  )
}

export function offerWorkspaceEditUndo(undo: () => Promise<void>, release: () => void) {
  const id = toast.success(t('ideFix.applied', 'Edits applied.'), {
    duration: 60_000,
    onDismiss: release,
    onAutoClose: release,
    action: {
      label: t('ideFix.undo', 'Undo workspace edit'),
      onClick(event) {
        event.preventDefault()
        void undo().then(
          () => {
            toast.dismiss(id)
            release()
          },
          (error: unknown) => toast.error(error instanceof Error ? error.message : String(error))
        )
      }
    }
  })
}
