import { create } from 'zustand'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import {
  getRuntimeEnvironmentRegistration,
  type RuntimeEnvironmentRegistration
} from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'

type VisibleCoverage = {
  handle: string
  markers: boolean
  pairing?: RuntimeEnvironmentRegistration
}

function workspaceKey({ root, worktreeId, target }: EditorSourceWorkspace): string {
  return JSON.stringify([
    target.kind === 'environment' ? target.environmentId : null,
    worktreeId,
    normalizeRuntimePathForComparison(root)
  ])
}

function registration({ target }: EditorSourceWorkspace) {
  return target.kind === 'environment'
    ? getRuntimeEnvironmentRegistration(target.environmentId)
    : undefined
}

export const useProjectCoverage = create<{ byWorkspace: ReadonlyMap<string, VisibleCoverage> }>(
  () => ({ byWorkspace: new Map() })
)

export function visibleProjectCoverage(
  workspace: EditorSourceWorkspace,
  state = useProjectCoverage.getState()
): VisibleCoverage | undefined {
  const selection = state.byWorkspace.get(workspaceKey(workspace))
  const paired = registration(workspace)
  return selection?.pairing === paired && (workspace.target.kind === 'local' || paired)
    ? selection
    : undefined
}

export function setVisibleProjectCoverage(
  workspace: EditorSourceWorkspace,
  handle?: string,
  markers = true
) {
  useProjectCoverage.setState((state) => {
    const byWorkspace = new Map(state.byWorkspace)
    const key = workspaceKey(workspace)
    byWorkspace.delete(key)
    if (handle) {
      if (byWorkspace.size >= 24) {
        const oldest = byWorkspace.keys().next().value
        if (oldest !== undefined) {
          byWorkspace.delete(oldest)
        }
      }
      byWorkspace.set(key, { handle, markers, pairing: registration(workspace) })
    }
    return { byWorkspace }
  })
}
