import { describe, expect, it } from 'vitest'
import {
  agentRollupState,
  rollupAgentLineageSubtree,
  type AgentRollupEntry
} from './agent-tree-rollup-model'
import { buildAgentRowLineageTree, type AgentLineageSourceRow } from './agent-row-lineage-model'
import type {
  AgentStatusEntry,
  AgentStatusState
} from '../../../../../shared/agent-status/contracts/agent-status-types'

type Node = AgentLineageSourceRow & {
  state: AgentStatusState
  tokens?: number
  entry: AgentLineageSourceRow['entry'] &
    Pick<AgentStatusEntry, 'state' | 'mainAgent' | 'interrupted'>
}

function node(
  paneKey: string,
  state: AgentStatusState,
  parentPaneKey?: string,
  tokens?: number
): Node {
  return {
    paneKey,
    state,
    entry: {
      state,
      terminalHandle: `terminal-${paneKey}`,
      orchestration: parentPaneKey ? { taskId: 't', dispatchId: 'd', parentPaneKey } : undefined
    },
    ...(tokens !== undefined ? { tokens } : {})
  }
}

function describeNode(row: Node): AgentRollupEntry {
  return {
    paneKey: row.paneKey,
    label: row.paneKey,
    state: agentRollupState(row),
    ...(row.tokens !== undefined ? { observedTokens: row.tokens } : {})
  }
}

describe('rollupAgentLineageSubtree', () => {
  it('rolls every nested arm into one count, counts waiting+blocked together, and only sums recorded tokens', () => {
    const tree = buildAgentRowLineageTree([
      node('lead', 'working'),
      node('mid', 'blocked', 'lead'),
      node('leaf-1', 'done', 'mid', 120),
      node('leaf-2', 'waiting', 'lead'),
      node('leaf-3', 'done', 'mid')
    ])

    const { rollup } = rollupAgentLineageSubtree(tree, 'lead', describeNode)

    expect(rollup.agentCount).toBe(4)
    expect(rollup.counts).toEqual({ working: 0, waiting: 2, failed: 0, done: 2, idle: 0 })
    expect(rollup.observedTokens).toBe(120)
    expect(rollup.tokensRecorded).toBe(1)
    expect(rollup.tokensUnrecorded).toBe(3)
  })

  it('omits the token total rather than inventing zero when no descendant recorded any', () => {
    const tree = buildAgentRowLineageTree([node('lead', 'working'), node('child', 'done', 'lead')])

    const { rollup } = rollupAgentLineageSubtree(tree, 'lead', describeNode)

    expect('observedTokens' in rollup).toBe(false)
    expect(rollup.tokensUnrecorded).toBe(1)
  })

  it('terminates on a closed parent cycle instead of recursing forever', () => {
    const cyclic = {
      rootRows: [],
      childrenByParentPaneKey: new Map([
        ['a', [node('b', 'working', 'a')]],
        ['b', [node('a', 'working', 'b')]]
      ]),
      childPaneKeys: new Set(['a', 'b'])
    }

    const { entries } = rollupAgentLineageSubtree(cyclic, 'a', describeNode)

    expect(entries.map((entry) => entry.paneKey)).toEqual(['b'])
  })

  it('counts a shared child once and never counts the root', () => {
    const tree = buildAgentRowLineageTree([
      node('root', 'working'),
      node('a', 'working', 'root'),
      node('b', 'working', 'a')
    ])
    const diamond = {
      ...tree,
      childrenByParentPaneKey: new Map([
        ...tree.childrenByParentPaneKey,
        ['b', [node('shared', 'done', 'b')]],
        ['a', [...(tree.childrenByParentPaneKey.get('a') ?? []), node('shared', 'done', 'a')]]
      ])
    }

    const { entries, rollup } = rollupAgentLineageSubtree(diamond, 'root', describeNode)

    expect(entries.filter((entry) => entry.paneKey === 'shared')).toHaveLength(1)
    expect(rollup.agentCount).toBe(3)
    expect(rollup.counts.done).toBe(1)
  })
})

describe('agentRollupState', () => {
  it('lets a failed lead verdict outrank a working combined state', () => {
    const failed = node('lead', 'working')
    failed.entry.mainAgent = { state: 'done', outcome: 'failure', stateStartedAt: 0 }

    expect(agentRollupState(failed)).toBe('failed')
  })
})
