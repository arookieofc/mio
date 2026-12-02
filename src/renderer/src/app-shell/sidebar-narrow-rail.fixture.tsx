import { ConfirmationDialogProvider } from '../components/dismiss/confirmation/confirmation-dialog'
import { stubBots } from '../component-fixtures/fixture-bots'
import { defineFixture } from '../component-fixtures/component-fixture'
import { useAppStore } from '../store'
import { useAppChromeLayout } from './chrome/use-app-chrome-layout'
import { useFloatingWorkspacePanel } from '../components/floating-terminal/workspace/use-floating-workspace-panel'
import { AppWorkspaceShell } from './AppWorkspaceShell'

function Shell() {
  const layout = useAppChromeLayout()
  const floatingWorkspace = useFloatingWorkspacePanel()
  return (
    <div className="flex h-[440px]">
      <ConfirmationDialogProvider>
        <AppWorkspaceShell layout={layout} floatingWorkspace={floatingWorkspace} />
      </ConfirmationDialogProvider>
    </div>
  )
}

function dock(
  side: 'left' | 'right',
  open: boolean,
  width = 1080,
  position: 'side' | 'top' = 'side'
) {
  return defineFixture({
    width,
    store: {
      activeView: 'terminal',
      sidebarOpen: side === 'right' || !open,
      rightSidebarOpen: open,
      activityBarPosition: position
    },
    setup: () => {
      stubBots([])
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
      const landing = '[data-workspace-shell-content] h1'
      if (!frame.querySelector(landing)) {
        await new Promise<void>((resolve) => {
          const observer = new MutationObserver(() => {
            if (frame.querySelector(landing)) {
              observer.disconnect()
              resolve()
            }
          })
          observer.observe(frame, { childList: true, subtree: true })
        })
      }
      const nav = frame.querySelector('[data-app-rail-nav]')?.getBoundingClientRect()
      const shell = frame.querySelector('[data-tool-workspace]')?.getBoundingClientRect()
      if (!nav || !shell || Math.abs(nav.left - shell.right) > 1 || nav.width !== 40) {
        throw new Error('Application navigation must occupy the rightmost 40px')
      }
      const docks = frame.querySelectorAll<HTMLElement>('[data-tool-dock]')
      const rail = docks[0]
      if (docks.length !== 1 || rail.dataset.toolDock !== side) {
        throw new Error('Unexpected tool dock placement')
      }
      const state = useAppStore.getState()
      if (!open && side === 'left') {
        const list = frame.querySelector<HTMLElement>('#workspace-list-region')
        if (
          rail.offsetWidth !== 0 ||
          rail.querySelector('button') ||
          !list ||
          Math.abs(list.getBoundingClientRect().left - shell.left) > 1
        ) {
          throw new Error(
            'Collapsed left tools must leave the workspace list against the window edge'
          )
        }
        state.setRightSidebarOpen(true)
        await new Promise(requestAnimationFrame)
        if (!frame.querySelector('[data-right-sidebar-panel]')) {
          throw new Error('Tool shortcut must restore the panel')
        }
        state.setRightSidebarOpen(false)
        state.setSidebarOpen(true)
        await new Promise(requestAnimationFrame)
      }
      if (!open && side === 'right' && rail.offsetWidth !== 40) {
        throw new Error('Collapsed right tools must retain their rail')
      }
      if (open && width === 420 && (rail.offsetWidth !== 40 || state.rightSidebarWidth !== 280)) {
        throw new Error('Narrow layout must overlay without persisting a new width')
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
