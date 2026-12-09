import type { AgentRowState } from '../../../../../shared/agent-status/presentation/agent-row-decay-state'
import type { AgentRowLineageTree, AgentLineageSourceRow } from './agent-row-lineage-model'
import { agentVerdictDisplayMark } from '../../../../../shared/agent-status/lifecycle/agent-main-agent-verdict'
import type { AgentStatusEntry } from '../../../../../shared/agent-status/contracts/agent-status-types'

/** One rollup arm; `blocked` folds into waiting because both mean the work cannot proceed alone. */
export type AgentRollupState = 'working' | 'waiting' | 'failed' | 'done' | 'idle'

export type AgentRollupEntry = {
  paneKey: string
  label: string
  state: AgentRollupState
  /** The provider's latest total for this arm; absent when the host never reported one. */
  observedTokens?: number
}

export type AgentTreeRollup = {
  /** Every descendant below the root, never the root itself. */
  agentCount: number
  counts: Record<AgentRollupState, number>
  /** Sum of recorded totals only; undefined when no descendant recorded tokens. */
  observedTokens?: number
  tokensRecorded: number
  tokensUnrecorded: number
}

const ROLLUP_STATES: readonly AgentRollupState[] = ['working', 'waiting', 'failed', 'done', 'idle']

function emptyCounts(): Record<AgentRollupState, number> {
  return { working: 0, waiting: 0, failed: 0, done: 0, idle: 0 }
}

/** A failed verdict outranks the combined state so a failed lead still reads failed while children run. */
export function agentRollupState(row: {
  entry: Pick<AgentStatusEntry, 'state' | 'mainAgent' | 'interrupted'> &
    AgentLineageSourceRow['entry']
  state?: AgentRowState
}): AgentRollupState {
  if (agentVerdictDisplayMark(row.entry) === 'failed') {
    return 'failed'
  }
  const state: AgentStatusEntry['state'] | AgentRowState = row.state ?? row.entry.state
  switch (state) {
    case 'working':
      return 'working'
    case 'blocked':
    case 'waiting':
      return 'waiting'
    case 'done':
      return 'done'
    case 'idle':
    case 'unverifiable':
      return 'idle'
  }
}

function summarize(entries: readonly AgentRollupEntry[]): AgentTreeRollup {
  const counts = emptyCounts()
  let observedTokens: number | undefined
  let tokensRecorded = 0
  for (const entry of entries) {
    counts[entry.state] += 1
    if (entry.observedTokens === undefined) {
      continue
    }
    observedTokens = (observedTokens ?? 0) + entry.observedTokens
    tokensRecorded += 1
  }
  return {
    agentCount: entries.length,
    counts,
    ...(observedTokens !== undefined ? { observedTokens } : {}),
    tokensRecorded,
    tokensUnrecorded: entries.length - tokensRecorded
  }
}

/** Depth-first descendants of `parentPaneKey`, each arm at most once, so cyclic edges terminate. */
export function rollupAgentLineageSubtree<T extends AgentLineageSourceRow>(
  tree: AgentRowLineageTree<T>,
  parentPaneKey: string,
  describe: (row: T) => AgentRollupEntry
): { entries: AgentRollupEntry[]; rollup: AgentTreeRollup } {
  const entries: AgentRollupEntry[] = []
  const visited = new Set<string>([parentPaneKey])
  const walk = (paneKey: string): void => {
    for (const row of tree.childrenByParentPaneKey.get(paneKey) ?? []) {
      if (visited.has(row.paneKey)) {
        continue
      }
      visited.add(row.paneKey)
      entries.push(describe(row))
      walk(row.paneKey)
    }
  }
  walk(parentPaneKey)
  return { entries, rollup: summarize(entries) }
}

/** Roll up already-collected arms, for surfaces whose host publishes a flat child roster. */
export function rollupAgentEntries(entries: readonly AgentRollupEntry[]): AgentTreeRollup {
  return summarize(entries)
}

export function agentRollupStateCount(rollup: AgentTreeRollup, state: AgentRollupState): number {
  return rollup.counts[state] ?? 0
}

export function agentRollupHasState(rollup: AgentTreeRollup, state: AgentRollupState): boolean {
  return agentRollupStateCount(rollup, state) > 0
}

export { ROLLUP_STATES as AGENT_ROLLUP_STATES }
