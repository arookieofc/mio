import React, { useMemo } from 'react'
import type { DashboardAgentRow } from './dashboard-agent-row'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { agentRollupState, type AgentRollupEntry } from './agent-tree-rollup-model'
import { useWorktreeAgentRows } from '../../sidebar/workspace-card/activity/useWorktreeAgentRows'
import { AgentLineageRollupBadge } from './AgentLineageRollupBadge'

function subagentRowId(parentPaneKey: string, paneKey: string): string {
  const prefix = `${parentPaneKey}\u0000subagent:`
  return paneKey.startsWith(prefix) ? paneKey.slice(prefix.length) : paneKey
}

/**
 * Every transitive child from the rows already on screen, each once. Synthetic subagent rows
 * carry their recorded `totalTokens`; hook status rows do not, so the badge omits that arm.
 */
export function lineageDescendantEntries(
  parentPaneKey: string,
  rows: readonly DashboardAgentRow[]
): AgentRollupEntry[] {
  const byParent = new Map<string, DashboardAgentRow[]>()
  for (const row of rows) {
    const parent = row.entry.orchestration?.parentPaneKey
    if (!parent || parent === row.paneKey) {
      continue
    }
    const siblings = byParent.get(parent)
    if (siblings) {
      siblings.push(row)
    } else {
      byParent.set(parent, [row])
    }
  }
  const entries: AgentRollupEntry[] = []
  const visited = new Set<string>([parentPaneKey])
  const walk = (paneKey: string): void => {
    for (const row of byParent.get(paneKey) ?? []) {
      if (visited.has(row.paneKey)) {
        continue
      }
      visited.add(row.paneKey)
      const tokens = row.childRow?.totalTokens
      entries.push({
        paneKey: subagentRowId(paneKey, row.paneKey),
        label: row.childRow?.name || row.entry.orchestration?.displayName?.trim() || row.agentType,
        state: agentRollupState(row),
        ...(tokens !== undefined ? { observedTokens: tokens } : {})
      })
      walk(row.paneKey)
    }
  }
  walk(parentPaneKey)
  return entries
}

/** The lineage parent's folded summary; clicks stay inside the row's own disclosure. */
export function AgentLineageParentRollup({
  parentPaneKey,
  worktreeId,
  hostId,
  className
}: {
  parentPaneKey: string
  worktreeId: string
  hostId?: ExecutionHostId
  className?: string
}): React.JSX.Element | null {
  const rows = useWorktreeAgentRows(worktreeId, true, hostId)
  const entries = useMemo(
    () => lineageDescendantEntries(parentPaneKey, rows),
    [parentPaneKey, rows]
  )
  return <AgentLineageRollupBadge entries={entries} className={className} />
}
