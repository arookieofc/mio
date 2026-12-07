import type { AgentDotState } from '@/components/agent/status/AgentStateDot'
import type { DashboardAgentRow as DashboardAgentRowData } from '@/components/dashboard/rows/dashboard-agent-row'
import { formatAgentTypeLabel } from '../../../../../../shared/agent-status/presentation/agent-type-label'
import { agentRowDisplayDotState as getAgentDotState } from '../../../../../../shared/agent-row-dot-state'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'

export type SummaryAgentGroup = {
  state: AgentDotState
  agents: DashboardAgentRowData[]
}

export const SUMMARY_STATE_ORDER: readonly AgentDotState[] = [
  'waiting',
  'blocked',
  // Failures outrank live work, but pending questions come first.
  'failed',
  'working',
  'monitoring',
  'unconfirmed',
  // A user stop is neither new work nor clean completion.
  'interrupted',
  'done',
  // A held but silent pane ranks above idle and below every reporting state.
  'unverifiable',
  'idle'
]

const SUMMARY_STATE_COPY: Partial<Record<AgentDotState, readonly [string, string]>> = {
  unverifiable: ['notReporting', 'not reporting'],
  permission: ['needsAttention', 'needs attention']
}

function summaryStateCopy(state: AgentDotState): readonly [string, string] {
  return SUMMARY_STATE_COPY[state] ?? [state, state]
}

export function formatSummaryStateLabel(state: AgentDotState, t: Translate = translate): string {
  const [key, label] = summaryStateCopy(state)
  return t(`sidebar.agentSummary.state.${key}`, label)
}

// Per-state plural keys let locales inflect the status word for its count.
export function formatStateCount(
  state: AgentDotState,
  count: number,
  t: Translate = translate
): string {
  const [key, label] = summaryStateCopy(state)
  const fallback = `{{count}} ${label}`
  return t(`sidebar.agentSummary.stateCount.${key}`, fallback, {
    count,
    defaultValue_one: fallback
  })
}

// The _one form drops "All" because a lone agent reads "1 agent done".
export function formatAllAgentsInState(
  state: AgentDotState,
  count: number,
  t: Translate = translate
): string {
  const [key, label] = summaryStateCopy(state)
  return t(`sidebar.agentSummary.allInState.${key}`, `All {{count}} agents ${label}`, {
    count,
    defaultValue_one: `{{count}} agent ${label}`
  })
}

/** Unread means an acknowledged-pending completion; live agents are never announced as unread. */
export function isUnreadDoneAgent(
  agent: DashboardAgentRowData,
  isUnread: ((agent: DashboardAgentRowData) => boolean) | undefined
): boolean {
  return isUnread !== undefined && getAgentDotState(agent) === 'done' && isUnread(agent)
}

/** One group per state for the folded pill; unread stays in the label, never a separate glyph. */
export function buildSummaryAgentGroups(agents: DashboardAgentRowData[]): SummaryAgentGroup[] {
  const groups = new Map<AgentDotState, DashboardAgentRowData[]>()
  for (const agent of agents) {
    const dotState = getAgentDotState(agent)
    const group = groups.get(dotState)
    if (group) {
      group.push(agent)
    } else {
      groups.set(dotState, [agent])
    }
  }
  return SUMMARY_STATE_ORDER.flatMap((state) => {
    const groupAgents = groups.get(state)
    return groupAgents ? [{ state, agents: groupAgents }] : []
  })
}

export function summarizeAgents(
  agents: DashboardAgentRowData[],
  subjectLabel: string,
  t: Translate = translate
): string {
  const counts = new Map<AgentDotState, number>()
  for (const agent of agents) {
    const dotState = getAgentDotState(agent)
    counts.set(dotState, (counts.get(dotState) ?? 0) + 1)
  }
  const states = SUMMARY_STATE_ORDER.filter((state) => (counts.get(state) ?? 0) > 0)
  if (states.length === 1) {
    return formatAllAgentsInState(states[0], agents.length, t)
  }
  return t('sidebar.agentSummary.mixedStates', '{{subject}}: {{states}}', {
    subject: subjectLabel,
    states: states.map((state) => formatStateCount(state, counts.get(state) ?? 0, t)).join(', ')
  })
}

export function summarizeAgentIdentities(
  agents: DashboardAgentRowData[],
  t: Translate = translate
): string {
  return agents
    .map((agent) => {
      const agentLabel = formatAgentTypeLabel(agent.agentType)
      const stateLabel = formatSummaryStateLabel(getAgentDotState(agent), t)
      return t('sidebar.agentSummary.agentIdentityState', '{{agent}} {{status}}', {
        agent: agentLabel,
        status: stateLabel
      })
    })
    .join('; ')
}

export function selectSummaryGroupIconAgents(
  agents: DashboardAgentRowData[],
  maxCount: number
): DashboardAgentRowData[] {
  const groups = new Map<string, { agents: DashboardAgentRowData[]; firstIndex: number }>()
  agents.forEach((agent, index) => {
    const key = agent.agentType ?? 'unknown'
    const group = groups.get(key)
    if (group) {
      group.agents.push(agent)
    } else {
      groups.set(key, { agents: [agent], firstIndex: index })
    }
  })
  const sortedGroups = [...groups.values()].sort(
    (a, b) => b.agents.length - a.agents.length || a.firstIndex - b.firstIndex
  )
  const selected: DashboardAgentRowData[] = []
  for (const group of sortedGroups) {
    if (selected.length >= maxCount) {
      break
    }
    selected.push(group.agents[0])
  }
  return selected
}
