import { defineFixture } from '../../../component-fixtures/component-fixture'
import { AgentLineageRollupBadge } from './AgentLineageRollupBadge'
import type { AgentRollupEntry } from './agent-tree-rollup-model'

const recorded: AgentRollupEntry[] = [
  { paneKey: 'lead', label: 'Database migration lead', state: 'working', observedTokens: 18_400 },
  { paneKey: 'sql', label: 'SQL plan verifier', state: 'done', observedTokens: 6_200 },
  { paneKey: 'seed', label: 'Staging dry-run', state: 'failed' },
  { paneKey: 'docs', label: 'Release notes writer', state: 'waiting' },
  { paneKey: 'lint', label: 'Contrast & ARIA audit', state: 'done', observedTokens: 3_400 }
]

/** No arm recorded a total, so the badge must not print a token number. */
const unrecorded: AgentRollupEntry[] = [
  { paneKey: 'a', label: 'Backend worker', state: 'working' },
  { paneKey: 'b', label: 'Frontend worker', state: 'waiting' }
]

export const recordedRollup = defineFixture({
  width: 360,
  render: () => <AgentLineageRollupBadge entries={recorded} defaultOpen />
})

export const collapsed = defineFixture({
  width: 360,
  render: () => <AgentLineageRollupBadge entries={recorded} />
})

export const unrecordedTokens = defineFixture({
  width: 320,
  render: () => <AgentLineageRollupBadge entries={unrecorded} />
})

export const narrow = defineFixture({
  width: 210,
  render: () => <AgentLineageRollupBadge entries={recorded} defaultOpen />
})
