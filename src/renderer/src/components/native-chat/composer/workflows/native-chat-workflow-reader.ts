import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { readRuntimeFileContent } from '@/runtime/files/reads/runtime-file-read-client'
import { readRuntimeDirectory } from '@/runtime/files/reads/runtime-directory-read'
import { parseExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { WorkflowWorkspace } from './native-chat-workflow-workspace'
export function chatWorkflowReader({
  host,
  workspaceId,
  path,
  pairingRevision
}: WorkflowWorkspace) {
  const target = ipcOrRuntimeTargetForHostId(host)
  if (!target) {
    throw new Error('The workflow workspace host is unavailable.')
  }
  const parsed = parseExecutionHostId(host)
  const context = {
    target,
    expectedEnvironmentPairingRevision: pairingRevision,
    worktreeId: workspaceId,
    worktreePath: path,
    connectionId: parsed?.kind === 'ssh' ? parsed.targetId : undefined
  }
  return {
    list: (dir: string) => readRuntimeDirectory(context, dir),
    read: (filePath: string) =>
      readRuntimeFileContent({
        ...context,
        filePath,
        relativePath: filePath.slice(path.replace(/[\\/]+$/, '').length + 1)
      })
  }
}
