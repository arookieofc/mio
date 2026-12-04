import { showWorkspacePanel } from './workspace-panel/workspace-panel-state'
import { ListChecks, Play } from 'lucide-react'
import type { Translate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'

import type { OpenIdeaSourceTest } from '../../../../shared/rpc-contract/editor/openidea-run'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'

export function workspaceEditorActions(t: Translate) {
  return [
    { modal: 'project-run', label: t('projectRun.title', 'Run and Test'), icon: Play },
    {
      modal: 'project-problems',
      label: t('projectProblems.title', 'Workspace problems'),
      icon: ListChecks
    }
  ] as const
}

export function openWorkspaceEditorDialog(
  modal: 'project-run' | 'project-problems',
  worktreeId: string,
  hostId: ExecutionHostId,
  taskRun?: string,
  sourceTest?: OpenIdeaSourceTest
) {
  if (!sourceTest && showWorkspacePanel(modal, worktreeId, hostId, taskRun)) {
    return
  }
  const host = parseExecutionHostId(hostId)
  useAppStore.getState().openModal(modal, {
    worktreeId,
    taskRun,
    hostId,
    ...(sourceTest ? { sourceTest, sourceTestHandle: createNonSecureContextUuid() } : {}),
    pairingRevision:
      host?.kind === 'runtime' ? getRuntimeEnvironmentRevision(host.environmentId) : undefined
  })
}

export function openSourceTestRun(
  worktreeId: string,
  hostId: ExecutionHostId,
  test: OpenIdeaSourceTest
): void {
  openWorkspaceEditorDialog('project-run', worktreeId, hostId, undefined, test)
}
