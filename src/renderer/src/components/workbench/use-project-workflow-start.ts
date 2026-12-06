import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import { folderWorkspaceKey } from '../../../../shared/workspace/identity/workspace-scope'
import { useRef, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { ipcOrRuntimeTargetForHostId } from '@/runtime/rpc/targets/runtime-client-target'
import { useAppStore } from '@/store/index'
import type { AutomationRun } from '../../../../shared/automations/history/automation-run'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { HarnessPolicy } from '../../../../shared/harness/harness-policy'
import { createNonSecureContextUuid } from '../../../../shared/identifiers/non-secure-context-uuid'
import type { Repo } from '../../../../shared/repository/repo-types'
import { getRepoMainWorktreeId } from '../../../../shared/worktree/id'
import type { Worktree } from '../../../../shared/worktree/types'
import type { WorkflowAgentSelection } from './workflow-agent-turn'
import { compileWorkflowPipeline } from './workflow-pipeline'
import type { WorkflowNodeDef, WorkflowPreset } from './workflow-presets'

async function executeProjectWorkflowStart({
  workspaceId,
  host,
  preset,
  prompt,
  selection,
  harnessPolicy,
  labelOf,
  nameOf,
  requestRef,
  busyRef,
  setStarting,
  setError
}: {
  workspaceId: string
  host: ExecutionHostId
  preset: WorkflowPreset
  prompt: string
  selection: WorkflowAgentSelection
  harnessPolicy: HarnessPolicy
  labelOf: (node: WorkflowNodeDef) => string
  nameOf: (preset: WorkflowPreset) => string
  requestRef: { current: { key: string; id: string } | null }
  busyRef: { current: boolean }
  setStarting: (starting: boolean) => void
  setError: (error: string) => void
}): Promise<boolean> {
  busyRef.current = true
  setStarting(true)
  setError('')
  try {
    const target = ipcOrRuntimeTargetForHostId(host)
    if (!target) {
      throw new Error('The workflow workspace host is unavailable.')
    }
    const input = {
      workspace: `id:${workspaceId}`,
      name: nameOf(preset),
      prompt,
      agentId: selection.agent,
      ...(selection.draft?.agent === selection.agent
        ? { launchSetupPatch: { choices: selection.draft.choices } }
        : {}),
      pipeline: compileWorkflowPipeline(preset, harnessPolicy, selection, labelOf)
    }
    const key = JSON.stringify(input)
    const id =
      requestRef.current?.key === key ? requestRef.current.id : createNonSecureContextUuid()
    requestRef.current = { key, id }
    const { run } = await callRuntimeRpc<{ run: AutomationRun }>(
      target,
      'automation.startProjectWorkflow',
      { ...input, requestId: id },
      { timeoutMs: 60_000 }
    )
    requestRef.current = null
    const app = useAppStore.getState()
    app.openAutomationsPage()
    app.setPendingAutomationRunNavigation({
      automationId: run.automationId,
      runId: run.id,
      hostId: host,
      origin: 'runs'
    })
    return true
  } catch (cause) {
    setError(cause instanceof Error ? cause.message : String(cause))
    return false
  } finally {
    busyRef.current = false
    setStarting(false)
  }
}

export function useProjectWorkflowStart({
  selectedRepo,
  selectedFolder,
  activeWorktree,
  rootPath,
  startFolderWorkflow,
  host,
  harnessPolicy,
  labelOf,
  nameOf
}: {
  selectedRepo?: Repo | null
  selectedFolder?: FolderWorkspace
  activeWorktree?: Worktree | null
  rootPath?: string | null
  startFolderWorkflow: (
    preset: WorkflowPreset,
    prompt: string,
    selection: WorkflowAgentSelection
  ) => void
  host: ExecutionHostId
  harnessPolicy: HarnessPolicy
  labelOf: (node: WorkflowNodeDef) => string
  nameOf: (preset: WorkflowPreset) => string
}) {
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const request = useRef<{ key: string; id: string } | null>(null)

  async function start(preset: WorkflowPreset, prompt: string, selection: WorkflowAgentSelection) {
    if (!selectedRepo && !selectedFolder) {
      startFolderWorkflow(preset, prompt, selection)
      return true
    }
    if (busy.current) {
      return false
    }
    const workspaceId = selectedFolder
      ? folderWorkspaceKey(selectedFolder.id)
      : selectedRepo &&
          activeWorktree?.repoId === selectedRepo.id &&
          activeWorktree.path === rootPath
        ? activeWorktree.id
        : selectedRepo && getRepoMainWorktreeId(selectedRepo)
    if (!workspaceId) {
      return false
    }
    return await executeProjectWorkflowStart({
      workspaceId,
      host,
      preset,
      prompt,
      selection,
      harnessPolicy,
      labelOf,
      nameOf,
      requestRef: request,
      busyRef: busy,
      setStarting,
      setError
    })
  }
  return { start, starting, error }
}
