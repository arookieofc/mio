import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { launchAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/agent-tab-shortcut-launch'
import { resolveTerminalAgentTabShortcut } from '@/components/terminal/keyboard-shortcuts/terminal-agent-tab-shortcut'
import { useAppStore } from '@/store'
import { isExecutionHostAliasForWorktree } from '@/lib/workspace/ownership/worktree-execution-host-alias'
import { getRepoExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { areRuntimePathsEqual } from '../../../../../shared/worktree/visibility/ownership'
import { getRepoMainWorktreeId } from '../../../../../shared/worktree/id'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import type { Worktree } from '../../../../../shared/worktree/types'
import type { ProjectSessionTarget } from './project-session-groups'
import { translate } from '@/i18n/i18n'

export async function launchProjectSession(
  target: ProjectSessionTarget,
  isCurrent: () => boolean
): Promise<boolean> {
  let workspaceId: string
  const hostId = target.kind === 'folder' ? target.hostId : getRepoExecutionHostId(target.repo)
  if (target.kind === 'folder') {
    workspaceId = target.workspaceId
  } else {
    const { repo } = target
    const isProjectCheckout = (worktree: Worktree) =>
      !worktree.isBare &&
      areRuntimePathsEqual(worktree.path, repo.path) &&
      isExecutionHostAliasForWorktree(hostId, worktree)
    const readCheckout = () => {
      const state = useAppStore.getState()
      const main = state.getKnownWorktreeById(getRepoMainWorktreeId(repo), hostId)
      if (main && isProjectCheckout(main)) {
        return main
      }
      const matches = selectWorktreesByRepo(state)[repo.id]?.filter(isProjectCheckout)
      return matches?.length === 1 ? state.getKnownWorktreeById(matches[0].id, hostId) : undefined
    }
    let checkout = readCheckout()
    if (!checkout) {
      await useAppStore.getState().fetchWorktrees(repo.id, { executionHostId: hostId })
      if (!isCurrent()) {
        return false
      }
      checkout = readCheckout()
    }
    if (!checkout) {
      throw new Error(
        translate(
          'auto.store.slices.worktrees.c6cf133786',
          'This workspace is no longer available.'
        )
      )
    }
    workspaceId = checkout.id
  }

  if (
    !isCurrent() ||
    activateAndRevealWorkspace(workspaceId, {
      executionHostId: hostId,
      navigationIntent: 'user-open',
      clearSidebarFilters: false,
      revealInSidebar: false,
      providesInitialSurface: true
    }) === false
  ) {
    return false
  }
  const isTargetCurrent = (): boolean => {
    const state = useAppStore.getState()
    return (
      state.activeWorktreeId === workspaceId &&
      state.activeWorkspaceExecutionHostId === hostId &&
      state.activeView === 'terminal'
    )
  }
  if (!isTargetCurrent()) {
    return false
  }
  launchAgentTabShortcut(
    workspaceId,
    resolveTerminalAgentTabShortcut({
      activeWorktreeId: workspaceId,
      keybindings: useAppStore.getState().keybindings,
      matchShortcut: (actionId) => actionId === 'tab.newAgent'
    }),
    isTargetCurrent
  )
  return true
}
