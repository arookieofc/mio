import { useAppStore } from '@/store'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { ProjectTool } from '../../../../../shared/rpc-contract/editor/openidea-tools'

export function openWorkspaceTools(
  worktreeId: string,
  hostId: ExecutionHostId,
  toolKind: ProjectTool['kind'],
  language?: string,
  expectedPairingRevision?: number
) {
  const host = parseExecutionHostId(hostId)
  const pairingRevision =
    host?.kind === 'runtime' ? getRuntimeEnvironmentRevision(host.environmentId) : undefined
  if (expectedPairingRevision !== undefined && expectedPairingRevision !== pairingRevision) {
    return
  }
  useAppStore.getState().openModal('project-tools', {
    worktreeId,
    hostId,
    toolKind,
    language,
    pairingRevision
  })
}
