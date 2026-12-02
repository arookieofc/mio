// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest'
import { useAppStore } from '@/store'
import { getDefaultSettings } from '../../../../../shared/orca-profiles/constants'
import { workspaceModeLayoutBundle } from '@/app-shell/workspace-mode'
import { selectWorkspaceListOpen } from '@/components/app-rail/app-rail-layout'
import { hasInteractiveActiveGitStatusConsumer } from '@/app-shell/platform/passive-macos-app-data-access'
import {
  rememberChangeScope,
  readRememberedChangeScope
} from '@/components/right-sidebar/source-control/panel/change-scope'

const initial = useAppStore.getState()
afterEach(() => useAppStore.setState(initial, true))

it('keeps list and tool visibility independent through Work and Code transitions', () => {
  const store = useAppStore.getState()
  for (const mode of ['work', 'code', 'work'] as const) {
    const layout = workspaceModeLayoutBundle(mode)
    useAppStore.setState({
      settings: {
        ...getDefaultSettings('/home'),
        experimentalAppRail: true,
        workspaceMode: mode,
        toolsSidebarPosition: layout.toolsSidebarPosition
      }
    })
    store.setSidebarOpen(layout.sidebarOpen)
    store.setRightSidebarOpen(layout.rightSidebarOpen)
    expect(selectWorkspaceListOpen(useAppStore.getState())).toBe(mode === 'work')
    store.showRightSidebarFiles()
    store.setSidebarOpen(true)
    expect(useAppStore.getState().rightSidebarOpen).toBe(true)
    store.toggleRightSidebar()
    store.showRightSidebarSearch()
    expect(selectWorkspaceListOpen(useAppStore.getState())).toBe(true)
    store.toggleSidebar()
    expect(useAppStore.getState().rightSidebarOpen).toBe(true)
  }
})

it('keeps session scope across tool visibility changes', () => {
  rememberChangeScope('wt', { kind: 'chat-session' }, 'host')
  for (const open of [true, false, true]) {
    useAppStore.getState().setRightSidebarOpen(open)
    const scope = readRememberedChangeScope('wt', 'host')
    expect(scope).toEqual({ kind: 'chat-session' })
    expect(
      hasInteractiveActiveGitStatusConsumer({
        activeWorktreeId: 'wt',
        worktreePath: '/wt',
        rightSidebarOpen: useAppStore.getState().rightSidebarOpen,
        rightSidebarTab: 'source-control',
        sourceControlShowingChatSession: scope.kind === 'chat-session'
      })
    ).toBe(false)
  }
  rememberChangeScope('wt', { kind: 'all' }, 'host')
})
