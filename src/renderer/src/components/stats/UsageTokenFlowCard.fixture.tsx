import { defineFixture } from '../../component-fixtures/component-fixture'
import { UsageTokenFlowCard } from './UsageTokenFlowCard'
import type { UsageProviderOverview } from './usage-overview-types'

function provider(
  id: UsageProviderOverview['id'],
  overrides: Partial<UsageProviderOverview>
): UsageProviderOverview {
  return {
    id,
    label: id,
    enabled: true,
    isScanning: false,
    hasData: true,
    lastScanCompletedAt: 1_766_000_000_000,
    lastScanError: null,
    sessions: 0,
    activityLabel: 'events',
    activityCount: 0,
    totalTokens: 0,
    newInputTokens: 0,
    outputTokens: 0,
    cacheTokens: 0,
    reasoningTokens: 0,
    estimatedCostUsd: null,
    hasPartialCost: false,
    topModel: null,
    topProject: null,
    activeDays: 1,
    models: [],
    ...overrides
  }
}

const pricedProviders: UsageProviderOverview[] = [
  provider('claude', {
    label: 'Claude',
    sessions: 42,
    totalTokens: 12_400_000,
    newInputTokens: 1_900_000,
    outputTokens: 2_100_000,
    cacheTokens: 8_400_000,
    estimatedCostUsd: 24.8,
    models: [
      { key: 'sonnet-4-5', label: 'Claude Sonnet 4.5', tokens: 8_200_000, estimatedCostUsd: 17.2 },
      { key: 'opus-4-1', label: 'Claude Opus 4.1', tokens: 3_100_000, estimatedCostUsd: 6.4 },
      { key: 'haiku-4-5', label: 'Claude Haiku 4.5', tokens: 1_100_000, estimatedCostUsd: 1.2 }
    ]
  }),
  provider('codex', {
    label: 'Codex',
    activityLabel: 'events',
    activityCount: 640,
    totalTokens: 7_800_000,
    newInputTokens: 2_400_000,
    outputTokens: 1_600_000,
    cacheTokens: 3_400_000,
    reasoningTokens: 400_000,
    estimatedCostUsd: 14.2,
    models: [
      { key: 'gpt-5.1-codex', label: 'gpt-5.1-codex', tokens: 5_600_000, estimatedCostUsd: 11.4 },
      {
        key: 'gpt-5-mini',
        label: 'gpt-5-mini',
        tokens: 2_200_000,
        estimatedCostUsd: 2.8
      }
    ]
  }),
  provider('opencode', {
    label: 'OpenCode',
    totalTokens: 3_100_000,
    newInputTokens: 800_000,
    outputTokens: 500_000,
    cacheTokens: 1_800_000,
    estimatedCostUsd: 4.6,
    models: [
      { key: 'kimi-k2', label: 'Kimi K2', tokens: 1_900_000, estimatedCostUsd: 2.9 },
      { key: 'qwen3-coder', label: 'Qwen3 Coder', tokens: 1_200_000, estimatedCostUsd: 1.7 }
    ]
  }),
  provider('muse', {
    label: 'Muse',
    totalTokens: 1_400_000,
    newInputTokens: 500_000,
    outputTokens: 300_000,
    cacheTokens: 600_000,
    estimatedCostUsd: 2.1,
    models: []
  })
]

const unpricedProviders: UsageProviderOverview[] = [
  ...pricedProviders.slice(0, 2),
  provider('opencode', {
    label: 'OpenCode',
    totalTokens: 3_100_000,
    newInputTokens: 800_000,
    outputTokens: 500_000,
    cacheTokens: 1_800_000,
    models: [{ key: 'kimi-k2', label: 'Kimi K2', tokens: 3_100_000, estimatedCostUsd: null }]
  })
]

export const tokens = defineFixture({
  width: 960,
  render: () => <UsageTokenFlowCard providers={pricedProviders} />
})

export const cost = defineFixture({
  width: 960,
  render: () => <UsageTokenFlowCard providers={pricedProviders} />,
  interact: (frame) => {
    frame.querySelectorAll<HTMLElement>('[role="tab"]')[1]?.click()
  }
})

export const unpricedCost = defineFixture({
  width: 960,
  render: () => <UsageTokenFlowCard providers={unpricedProviders} />,
  interact: (frame) => {
    frame.querySelectorAll<HTMLElement>('[role="tab"]')[1]?.click()
  }
})

export const empty = defineFixture({
  width: 720,
  render: () => <UsageTokenFlowCard providers={[]} />
})

export const narrow = defineFixture({
  width: 360,
  render: () => <UsageTokenFlowCard providers={pricedProviders} />
})
