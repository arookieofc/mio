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
      sidebarOpen: side === 'right',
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
      if (!open && rail.offsetWidth !== 40) {
        throw new Error('Collapsed dock must reserve 40px')
      }
      const state = useAppStore.getState()
      if (side === 'right' && !state.sidebarOpen) {
        throw new Error('Opposite workspace list unexpectedly closed')
      }
      if (open && width === 420 && (rail.offsetWidth !== 40 || state.rightSidebarWidth !== 280)) {
        throw new Error('Narrow layout must overlay without persisting a new width')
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
        useAppStore.getState().sidebarOpen ||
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
