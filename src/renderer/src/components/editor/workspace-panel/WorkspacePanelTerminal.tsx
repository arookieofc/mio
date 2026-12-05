import { useState } from 'react'
import { create } from 'zustand'
import { useShallow } from 'zustand/react/shallow'
import { resolveDashboardCardTerminalInput } from '@/components/dashboard/snapshot/dashboard-card-terminal-input'
import { readDashboardClientHost } from '@/components/dashboard/snapshot/dashboard-client-host'
import { resolvePaneKeyForPtyId } from '@/runtime/hosted-terminals/input/runtime-terminal-input-recording'
import { SquareTerminal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAppStore } from '@/store'
import { useTranslate } from '@/i18n/use-translate'
import { AgentTerminalPreview } from '@/components/dashboard/terminal-preview/AgentTerminalPreview'
import { createNewTerminalTab } from '@/components/terminal/tab-lifecycle/terminal-tab-create'
import {
  isWorkspacePanelCurrent,
  hideWorkspacePanel,
  type WorkspacePanelRequest
} from './workspace-panel-state'

type PanelTerminal = { status: 'starting' | 'failed' } | { status: 'created'; tabId: string }
const usePanelTerminals = create<{ sessions: Record<string, PanelTerminal> }>(() => ({
  sessions: {}
}))
function setSession(key: string, session: PanelTerminal) {
  usePanelTerminals.setState(({ sessions }) => ({ sessions: { ...sessions, [key]: session } }))
}
export default function WorkspacePanelTerminal({ request }: { request: WorkspacePanelRequest }) {
  const t = useTranslate()
  const key = JSON.stringify([request.worktreeId, request.hostId, request.pairingRevision])
  const [clientHost] = useState(readDashboardClientHost)
  const session = usePanelTerminals((s) => s.sessions[key])
  const tabId = session?.status === 'created' ? session.tabId : undefined
  const tab = useAppStore((s) => {
    if (!tabId) {
      return undefined
    }
    const owner = s.unifiedTabsByWorktree[request.worktreeId]?.find(
      (item) => item.entityId === tabId && item.contentType === 'terminal'
    )?.executionHostId
    if (owner && owner !== request.hostId) {
      return undefined
    }
    return s.tabsByWorktree[request.worktreeId]?.find((item) => item.id === tabId)
  })
  const ptyId = useAppStore((s) => tab && (tab.ptyId ?? s.ptyIdsByTabId[tab.id]?.[0]))
  const terminalInput = useAppStore(
    useShallow((s) => {
      if (!ptyId || !tab) {
        return null
      }
      const paneKey = resolvePaneKeyForPtyId(s.terminalLayoutsByTabId, ptyId)
      if (!paneKey) {
        return null
      }
      return resolveDashboardCardTerminalInput(s, {
        ptyId,
        paneKey,
        worktreeId: request.worktreeId,
        cwd:
          tab.startupCwd ?? s.getKnownWorktreeById(request.worktreeId, request.hostId)?.path ?? '',
        shellOverride: tab.shellOverride,
        launchAgent: tab.launchAgent,
        clientPlatform: clientHost.platform,
        userAgent: clientHost.userAgent,
        osRelease: clientHost.osRelease
      })
    })
  )
  function start() {
    if (!isWorkspacePanelCurrent(request)) {
      return
    }
    if (usePanelTerminals.getState().sessions[key]?.status === 'starting') {
      return
    }
    setSession(key, { status: 'starting' })
    createNewTerminalTab(request.worktreeId, undefined, {
      activate: false,
      onSettled: (ok, id) => {
        setSession(key, ok && id ? { status: 'created', tabId: id } : { status: 'failed' })
      }
    })
  }
  if (ptyId && tab) {
    return (
      <AgentTerminalPreview
        key={ptyId}
        ptyId={ptyId}
        terminalInput={terminalInput}
        className="h-full min-h-0 flex-1"
        linkSource={{
          worktreeId: request.worktreeId,
          executionHostId: request.hostId,
          tabId: tab.id,
          ptyId
        }}
        onRequestClose={() => hideWorkspacePanel(request)}
      />
    )
  }
  const starting = session?.status === 'starting' || Boolean(tab)
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2">
      {session?.status === 'failed' && (
        <p role="alert" className="text-sm text-destructive">
          {t('workspacePanel.terminalFailed', 'Could not open the workspace terminal.')}
        </p>
      )}
      <Button size="sm" variant="outline" disabled={starting} onClick={start}>
        <SquareTerminal />
        {starting
          ? t('workspacePanel.terminalStarting', 'Opening terminal…')
          : t('workspacePanel.newTerminal', 'New terminal')}
      </Button>
    </div>
  )
}
