import { expect, it } from 'vitest'
import { listOwnsDock, toolPanelVisibility, workspaceListVisibility } from './tool-dock-state'
import { hasInteractiveActiveGitStatusConsumer } from '@/app-shell/platform/passive-macos-app-data-access'
import {
  rememberChangeScope,
  readRememberedChangeScope
} from '@/components/right-sidebar/source-control/panel/change-scope'

it('resolves conflicting restored state and alternates content in the left dock', () => {
  const state = {
    settings: { toolsSidebarPosition: 'left' as const },
    sidebarOpen: true,
    rightSidebarOpen: true
  }
  expect(listOwnsDock(state)).toBe(false)
  const list = { ...state, ...workspaceListVisibility(state, true) }
  expect(listOwnsDock(list)).toBe(true)
  expect(list.rightSidebarOpen).toBe(false)
  expect(toolPanelVisibility(list, true)).toEqual({ sidebarOpen: false, rightSidebarOpen: true })
})

it('leaves the opposite list open and keeps session scope across tool visibility changes', () => {
  const state = {
    settings: { toolsSidebarPosition: 'right' as const },
    sidebarOpen: true,
    rightSidebarOpen: false
  }
  rememberChangeScope('wt', { kind: 'chat-session' }, 'host')
  for (const open of [true, false, true]) {
    const next = { ...state, ...toolPanelVisibility(state, open) }
    expect(listOwnsDock(next)).toBe(true)
    const scope = readRememberedChangeScope('wt', 'host')
    expect(scope).toEqual({ kind: 'chat-session' })
    expect(
      hasInteractiveActiveGitStatusConsumer({
        activeWorktreeId: 'wt',
        worktreePath: '/wt',
        rightSidebarOpen: next.rightSidebarOpen,
        rightSidebarTab: 'source-control',
        sourceControlShowingChatSession: scope.kind === 'chat-session'
      })
    ).toBe(false)
  }
  rememberChangeScope('wt', { kind: 'all' }, 'host')
})
