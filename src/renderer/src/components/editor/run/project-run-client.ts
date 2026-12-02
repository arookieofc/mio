import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type {
  OpenIdeaRunOperation,
  OpenIdeaRunResult
} from '../../../../../shared/rpc-contract/editor/openidea-run'
import { editorWorkspaceClient } from '@/lib/editor/file-operations/editor-workspace-client'

export function projectRunClient(worktreeId: string, hostId: ExecutionHostId) {
  const client = editorWorkspaceClient(worktreeId, hostId, 'project-run')
  if (!client) {
    return null
  }
  return {
    ...client,
    call: (operation: OpenIdeaRunOperation) =>
      client.request<OpenIdeaRunResult>('editor.projectRun', { operation })
  }
}
export type ProjectRunClient = NonNullable<ReturnType<typeof projectRunClient>>
