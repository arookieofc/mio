import type { WorkspacePanelRequest } from '../workspace-panel/workspace-panel-state'
import { saveWorkspaceBeforeRun } from './save-workspace-before-run'
import { useAppStore } from '@/store'
import { getOpenFileExecutionHostId } from '@/lib/workspace/ownership/unified-tab-host-ownership'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type {
  OpenIdeaRunOperation,
  OpenIdeaRunResult
} from '../../../../../shared/rpc-contract/editor/openidea-run'
import { editorWorkspaceClient } from '@/lib/editor/file-operations/editor-workspace-client'

export function projectRunClient(
  worktreeId: string,
  hostId: ExecutionHostId,
  panel?: WorkspacePanelRequest
) {
  const client = editorWorkspaceClient(worktreeId, hostId, 'project-run', panel)
  if (!client) {
    return null
  }
  return {
    ...client,
    call: async (operation: OpenIdeaRunOperation) => {
      if (
        operation.kind === 'start' ||
        operation.kind === 'startCoverage' ||
        operation.kind === 'startTest' ||
        operation.kind === 'rerunFailed'
      ) {
        const assertSaved = await saveWorkspaceBeforeRun(client.workspace, client.assertCurrent)
        assertSaved?.()
      }
      if (operation.kind === 'start' && operation.configId.startsWith('vscode-task:')) {
        const { openFiles, activeFileId } = useAppStore.getState()
        const file = openFiles.find(
          (f) =>
            f.id === activeFileId &&
            f.worktreeId === worktreeId &&
            getOpenFileExecutionHostId(f) === hostId
        )
        return client.request<OpenIdeaRunResult>('editor.projectRun', {
          operation: { ...operation, activeFile: file?.filePath }
        })
      }
      return client.request<OpenIdeaRunResult>('editor.projectRun', { operation })
    }
  }
}
export type ProjectRunClient = NonNullable<ReturnType<typeof projectRunClient>>
