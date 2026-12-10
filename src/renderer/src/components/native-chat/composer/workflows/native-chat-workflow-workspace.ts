import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { useAppStore } from '@/store/index'
import {
  toRuntimeExecutionHostId,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { findNativeChatTabOwnerWorktreeId } from '../../pane/ownership/native-chat-tab-owner'
import { resolveNativeChatAttachmentHost } from '../../attachments/uploads/native-chat-attachment-owner'
import type { NativeChatStructuredComposerTransport } from '../submit/native-chat-structured-composer-transport'

export type WorkflowWorkspace = {
  workspaceId: string
  host: ExecutionHostId
  path: string
  pairingRevision?: number
}
export function chatWorkflowWorkspace(
  tabId: string,
  session?: NativeChatStructuredComposerTransport
): WorkflowWorkspace | null {
  const state = useAppStore.getState()
  const workspaceId = session?.worktreeId ?? findNativeChatTabOwnerWorktreeId(state, tabId)
  if (!workspaceId) {
    return null
  }
  const host =
    session?.runtime === 'remote'
      ? session.runtimeEnvironmentId && toRuntimeExecutionHostId(session.runtimeEnvironmentId)
      : resolveNativeChatAttachmentHost(state, workspaceId)
  if (!host || (session?.runtime === 'local' && parseExecutionHostId(host)?.kind === 'runtime')) {
    return null
  }
  const path = state.getKnownWorktreeById(workspaceId, host)?.path
  const parsed = parseExecutionHostId(host)
  const pairingRevision =
    parsed?.kind === 'runtime' ? getRuntimeEnvironmentRevision(parsed.environmentId) : undefined
  if (parsed?.kind === 'runtime' && pairingRevision === undefined) {
    return null
  }
  return path ? { workspaceId, host, path, pairingRevision } : null
}
