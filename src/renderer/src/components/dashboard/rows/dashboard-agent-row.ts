import type {
  AgentStatusEntry,
  AgentType
} from '../../../../../shared/agent-status/contracts/agent-status-types'
import type { AgentRowState } from '../../../../../shared/agent-status/presentation/agent-row-decay-state'
import type { TerminalTab } from '../../../../../shared/workspace-layout/terminal-tab-types'
import type { AgentChildRowModel } from '../../../../../shared/agent-status/presentation/agent-child-row-model'
import type { AgentDotState } from '../../../../../shared/agent-dot-state'

export type DashboardAgentRow = {
  /** Synthetic subagent keys identify rows only; they have no PTY and must never be parsed as pane keys. */
  paneKey: string
  /** Title rows only: the live runtime pane slot whose title built the row; legacy `tabId:N` status keys name it. */
  runtimePaneId?: number
  entry: AgentStatusEntry
  tab: TerminalTab
  agentType: AgentType
  rowSource?: 'live' | 'subagent'
  state: AgentRowState
  /** Focus the parent pane for subagent rows, which have no pane of their own. */
  activationPaneKey?: string
  /** Sort by oldest stateHistory start, falling back to updatedAt when no history exists. */
  startedAt: number
  /** Subagent rows only: what the row shows, decided once for every surface. */
  childRow?: AgentChildRowModel
  lineage?: {
    depth: 0 | 1
    parentPaneKey?: string
    isFirstSibling: boolean
    isLastSibling: boolean
    childCount: number
  }
}

export type AgentRowProps = {
  agent: DashboardAgentRow
  showModel?: boolean
  /** Mark the exact clicked row while navigating to its tab. */
  onActivate: (tabId: string, paneKey: string) => void
  /** Injected so the rows share one timer for their relative timestamps. */
  now: number
  /** Uses the workspace card's unvisited signal. */
  isUnvisited?: boolean
  hideIdentityIcon?: boolean
  isFocusedPane?: boolean
  childAgentCount?: number
  childAgentsExpanded?: boolean
  /** Shown beside the collapsed count so hidden child work stays visible. */
  collapsedChildAgentsState?: AgentDotState
  onToggleChildAgents?: () => void
  /** Send-target mode changes row clicks from navigation to selection. */
  sendTargetStatus?: 'eligible' | 'disabled' | 'sending'
  sendTargetDisabledReason?: string
  onSendTargetClick?: (paneKey: string) => void
}
