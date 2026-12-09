import React from 'react'
import { Pin } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { useAppStore } from '@/store'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { WorkspaceStatus, Worktree } from '../../../../../../shared/worktree/types'
import { getWorktreeHostIdentity } from '../../../../../../shared/worktree/host-qualified-identity'
import WorktreeCard from '../../workspace-card/surface/WorktreeCard'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { getStructuredAgentSessionTabsByPaneKey } from '@/components/native-chat/session/status/structured-agent-session-tabs'
import { parsePaneKey } from '../../../../../../shared/workspace-layout/stable-pane-id'
import { activateWorktreeAgentPane } from '../../workspace-card/activity/use-worktree-agent-activation'
import { selectLiveAgentStatusEntriesForWorktree } from '../../workspace-card/activity/worktree-agent-row-selectors'
import {
  filterEntriesByAgentState,
  readWorkspaceCardPinned,
  workspaceAgentState,
  workspaceCardDetails,
  writeWorkspaceCardPinned,
  type WorkspaceAgentState
} from './workspace-kanban-card-details'
import { WorkspaceKanbanCardDetails } from './WorkspaceKanbanCardDetails'

type WorkspaceKanbanCardProps = {
  worktree: Worktree
  // Virtualization breaks DOM-index ordering; drop math needs the full lane position.
  laneIndex: number
  repo: Repo | undefined
  isActive: boolean
  isSelected: boolean
  selectedWorktrees?: readonly Worktree[]
  nativeDragEnabled?: boolean
  onActivate: () => void
  onSelectionGesture: (event: React.MouseEvent<HTMLElement>, worktreeId: string) => boolean
  onContextMenuSelect: (
    event: React.MouseEvent<HTMLElement>,
    worktree: Worktree
  ) => readonly Worktree[]
  onAssignWorkspaceStatus?: (worktreeIds: readonly string[], status: WorkspaceStatus) => void
}

function WorkspaceKanbanCard({
  worktree,
  laneIndex,
  repo,
  isActive,
  isSelected,
  selectedWorktrees,
  nativeDragEnabled = true,
  onActivate,
  onSelectionGesture,
  onContextMenuSelect,
  onAssignWorkspaceStatus
}: WorkspaceKanbanCardProps): React.JSX.Element {
  const t = useTranslate()
  useUiLanguageRevision()
  const worktreeIdentity = getWorktreeHostIdentity(worktree)
  const contextWorktrees =
    isSelected && selectedWorktrees && selectedWorktrees.length > 0 ? selectedWorktrees : undefined
  // Card-only memory: pinning never reorders the board or persists to the workspace.
  const [pinned, setPinned] = React.useState(readWorkspaceCardPinned)
  const [hovered, setHovered] = React.useState(false)
  const [activeAgentFilter, setActiveAgentFilter] = React.useState<WorkspaceAgentState | undefined>(
    undefined
  )
  const statusEntries = useAppStore((state) =>
    selectLiveAgentStatusEntriesForWorktree(state, worktree.id)
  )
  const changedEntries = useAppStore((state) => state.gitStatusByWorktree[worktree.id])
  const details = React.useMemo(
    () => workspaceCardDetails({ worktree, statusEntries, changedEntries }),
    [worktree, statusEntries, changedEntries]
  )
  const visibleAgents = React.useMemo(
    () =>
      filterEntriesByAgentState(statusEntries, activeAgentFilter).map((entry) => ({
        paneKey: entry.paneKey,
        state: workspaceAgentState(entry),
        label:
          entry.orchestration?.displayName?.trim() ||
          entry.prompt?.trim() ||
          entry.agentType ||
          entry.paneKey
      })),
    [activeAgentFilter, statusEntries]
  )
  const detailsOpen = pinned || hovered
  const togglePinned = React.useCallback(() => {
    setPinned((current) => {
      const next = !current
      writeWorkspaceCardPinned(next)
      return next
    })
  }, [])
  const activateAgent = React.useCallback(
    (paneKey: string) => {
      const state = useAppStore.getState()
      const tabId =
        getStructuredAgentSessionTabsByPaneKey(state.unifiedTabsByWorktree).get(paneKey)?.id ??
        parsePaneKey(paneKey)?.tabId
      if (tabId) {
        activateWorktreeAgentPane(worktree.id, tabId, paneKey)
      }
    },
    [worktree.id]
  )

  return (
    <div
      className="relative rounded-lg data-[workspace-board-card-area-selected=true]:ring-1 data-[workspace-board-card-area-selected=true]:ring-worktree-sidebar-ring/40"
      data-workspace-board-card-id={worktreeIdentity}
      data-workspace-board-worktree-id={worktree.id}
      data-workspace-board-card-index={laneIndex}
      data-workspace-board-card-mode="detailed"
      data-workspace-board-card-selected={isSelected ? 'true' : 'false'}
      data-workspace-board-pointer-draggable={nativeDragEnabled ? undefined : 'true'}
      data-workspace-board-card-details-open={detailsOpen ? 'true' : 'false'}
    >
      {worktree.isPinned ? (
        <Badge
          variant="outline"
          className="pointer-events-none absolute right-2 top-1.5 z-10 flex size-4 items-center justify-center rounded-full bg-background/90 p-0 text-muted-foreground"
          aria-label={t('auto.components.sidebar.WorkspaceKanbanCard.cefae8983e', 'Pinned')}
        >
          <Pin className="size-2.5" />
        </Badge>
      ) : null}
      <WorktreeCard
        worktree={worktree}
        repo={repo}
        isActive={isActive}
        isMultiSelected={isSelected}
        selectedWorktrees={contextWorktrees}
        nativeDragEnabled={nativeDragEnabled}
        onActivate={onActivate}
        onSelectionGesture={(event) => onSelectionGesture(event, worktreeIdentity)}
        onContextMenuSelect={(event) => onContextMenuSelect(event, worktree)}
        onAssignWorkspaceStatus={onAssignWorkspaceStatus}
      />
      <div onPointerEnter={() => setHovered(true)} onPointerLeave={() => setHovered(false)}>
        <WorkspaceKanbanCardDetails
          details={details}
          pinned={pinned}
          expanded={detailsOpen}
          onTogglePinned={togglePinned}
          activeAgentFilter={activeAgentFilter}
          onSelectAgentFilter={setActiveAgentFilter}
          onActivateAgent={activateAgent}
          visibleAgents={visibleAgents}
        />
      </div>
    </div>
  )
}

export default React.memo(WorkspaceKanbanCard)
