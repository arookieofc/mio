import { StatusBar } from '../components/status-bar/StatusBar'
import {
  makeRepo,
  makeWorktree
} from '../components/worktree-jump/worktree-jump-palette-test-fixtures'
import { ConfirmationDialogProvider } from '../components/dismiss/confirmation/confirmation-dialog'
import { stubBots } from '../component-fixtures/fixture-bots'
import { defineFixture } from '../component-fixtures/component-fixture'
import { useAppStore } from '../store'
import { useAppChromeLayout } from './chrome/use-app-chrome-layout'
import { useFloatingWorkspacePanel } from '../components/floating-terminal/workspace/use-floating-workspace-panel'
import { AppWorkspaceShell } from './AppWorkspaceShell'

const repo = {
  ...makeRepo(),
  displayName: 'advisor-ai-platform',
  path: '/projects/advisor-ai-platform'
}
const workspace = makeWorktree(`${repo.id}::${repo.path}`, repo.displayName, {
  hostId: 'local',
  path: repo.path,
  isMainWorktree: true
})

function Shell() {
  const layout = useAppChromeLayout()
  const floatingWorkspace = useFloatingWorkspacePanel()
  const style: React.CSSProperties & { '--collapsed-sidebar-header-width': string } = {
    '--collapsed-sidebar-header-width': `${layout.collapsedSidebarHeaderWidth}px`
  }
  return (
    <div className="flex h-[480px] flex-col" style={style}>
      <ConfirmationDialogProvider>
        <AppWorkspaceShell layout={layout} floatingWorkspace={floatingWorkspace} />
        <StatusBar floatingTerminalOpen={false} />
      </ConfirmationDialogProvider>
    </div>
  )
}

function dock(
  side: 'left' | 'right',
  open: boolean,
  width = 1080,
  position: 'side' | 'top' = 'side',
  listOpen = side === 'right'
) {
  return defineFixture({
    width,
    store: {
      activeView: 'terminal',
      repos: [repo],
      worktreesByRepo: { [repo.id]: [workspace] },
      activeWorktreeId: workspace.id,
      sidebarOpen: listOpen,
      statusBarVisible: true,
      rightSidebarOpen: open,
      activityBarPosition: position
    },
    setup: () => {
      stubBots([])
      window.api.fs.readDir = async () =>
        [
          '.github',
          'agent-core',
          'agent-indexer',
          'agent-ts',
          'backend',
          'docs',
          'frontend',
          'scripts',
          '.gitignore',
          'package.json',
          'README.md'
        ].map((name) => ({
          name,
          isDirectory: !name.includes('.') || name === '.github',
          isSymlink: false
        }))
      useAppStore.setState((s) => ({
        settings: s.settings && {
          ...s.settings,
          experimentalAppRail: true,
          workspaceMode: side === 'left' ? 'code' : 'work',
          toolsSidebarPosition: side
        }
      }))
    },
    render: () => <Shell />,
    interact: async (frame) => {
      const content = open ? '[data-file-explorer-row]' : '[data-tab-group-strip-id]'
      if (!frame.querySelector(content)) {
        await new Promise<void>((resolve) => {
          const observer = new MutationObserver(() => {
            if (frame.querySelector(content)) {
              observer.disconnect()
              resolve()
            }
          })
          observer.observe(frame, { childList: true, subtree: true })
        })
      }
      const docks = frame.querySelectorAll<HTMLElement>('[data-tool-dock]')
      const rail = docks[0]
      if (docks.length !== 1 || rail.dataset.toolDock !== side) {
        throw new Error('Unexpected tool dock placement')
      }
      if (!open && rail.offsetWidth !== 40) {
        throw new Error('Collapsed dock must reserve 40px')
      }
      const state = useAppStore.getState()
      const nav = frame.querySelector('[data-app-rail-nav]')?.getBoundingClientRect()
      const shell = frame.querySelector('[data-tool-workspace]')?.getBoundingClientRect()
      const list = frame.querySelector('#workspace-list-region')?.getBoundingClientRect()
      const status = frame.querySelector('[data-orca-status-bar]')?.getBoundingClientRect()
      const tool = rail.getBoundingClientRect()
      if (
        !nav ||
        !shell ||
        !list ||
        !status ||
        nav.width !== 40 ||
        nav.bottom !== status.top ||
        nav[side === 'left' ? 'right' : 'left'] !== shell[side === 'left' ? 'right' : 'left'] ||
        tool[side] !== shell[side] ||
        (side === 'left' ? list.right !== nav.left : list.left !== nav.right) ||
        list.width !== (listOpen ? state.sidebarWidth : 0)
      ) {
        throw new Error(
          'Navigation, list, tool dock and status bar must meet at their assigned edges'
        )
      }
      if (
        open &&
        (width === 420 || width === 760) &&
        (rail.offsetWidth !== 40 || state.rightSidebarWidth !== 280)
      ) {
        throw new Error('Narrow layout must overlay without persisting a new width')
      }
      if (
        open &&
        width >= 1080 &&
        tool.width !== state.rightSidebarWidth + (position === 'side' ? 40 : 0)
      ) {
        throw new Error('Wide workspace must reserve the full tool panel width')
      }
      if (width === 420) {
        state.setSidebarOpen(true)
        if (useAppStore.getState().rightSidebarOpen || !useAppStore.getState().sidebarOpen) {
          throw new Error('Opening the list in a narrow window must keep it accessible')
        }
        state.showRightSidebarFiles()
        if (
          useAppStore.getState().sidebarOpen ||
          !useAppStore.getState().rightSidebarOpen ||
          useAppStore.getState().sidebarWidth !== state.sidebarWidth ||
          useAppStore.getState().rightSidebarWidth !== state.rightSidebarWidth
        ) {
          throw new Error('Opening files must restore the tool without changing preferred widths')
        }
        await new Promise(requestAnimationFrame)
      }
      if (open || side === 'right') {
        return
      }
      const main = frame.querySelector<HTMLElement>('[data-workspace-shell-content]')
      const trigger = rail.querySelector<HTMLButtonElement>(
        position === 'side' ? '[data-activity-item-id="explorer"]' : '.sidebar-toggle'
      )
      if (!main || !trigger) {
        throw new Error('Missing dock trigger')
      }
      state.setSidebarOpen(true)
      await new Promise(requestAnimationFrame)
      main.focus()
      trigger.click()
      await new Promise(requestAnimationFrame)
      if (
        !useAppStore.getState().sidebarOpen ||
        !useAppStore.getState().rightSidebarOpen ||
        (position === 'top' && trigger.isConnected)
      ) {
        throw new Error('Tool content did not replace the collapsed state')
      }
      if (position === 'side') {
        trigger.click()
        if (document.activeElement !== main) {
          throw new Error('Tool did not return focus')
        }
      } else {
        useAppStore.getState().toggleRightSidebar()
      }
      await new Promise(requestAnimationFrame)
      state.setSidebarOpen(listOpen)
      await new Promise(requestAnimationFrame)
      if (rail.offsetWidth !== 40) {
        throw new Error('Tool did not collapse')
      }
    }
  })
}

export const codeOpen = dock('left', true)
export const codeClosed = dock('left', false)
export const workOpen = dock('right', true)
export const workClosed = dock('right', false)
export const narrow = dock('left', true, 420)
export const topClosed = dock('left', false, 840, 'top')
export const topOpen = dock('left', true, 1080, 'top')
export const codeWithWorkspaces = dock('left', true, 1280, 'side', true)
export const narrowWithWorkspaces = dock('left', true, 760, 'side', true)
