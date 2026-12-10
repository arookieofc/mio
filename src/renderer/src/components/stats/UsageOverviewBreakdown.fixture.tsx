import { defineFixture } from '../../component-fixtures/component-fixture'
import { ProviderUsageRow } from './usage-overview-sections'
import { UsageBreakdownSection } from './UsageBreakdownSection'
import type { UsageProviderOverview } from './usage-overview-types'

const baseProvider: UsageProviderOverview = {
  id: 'claude',
  label: 'Claude',
  enabled: true,
  isScanning: false,
  hasData: true,
  lastScanCompletedAt: Date.now(),
  lastScanError: null,
  sessions: 48,
  activityLabel: 'turns',
  activityCount: 612,
  totalTokens: 12_400_000,
  newInputTokens: 3_100_000,
  outputTokens: 2_200_000,
  cacheTokens: 7_100_000,
  reasoningTokens: 0,
  estimatedCostUsd: 41.28,
  hasPartialCost: true,
  topModel: 'claude-sonnet-4-5',
  topProject: 'mio',
  activeDays: 14,
  models: [
    { key: 'sonnet', label: 'claude-sonnet-4-5', tokens: 8_400_000, estimatedCostUsd: 31.4 },
    { key: 'haiku', label: 'claude-haiku-4', tokens: 2_600_000, estimatedCostUsd: 4.12 },
    {
      key: 'opus',
      label: 'claude-opus-4-1',
      tokens: 1_000_000,
      estimatedCostUsd: null,
      hasInferredPricing: true
    },
    { key: 'unknown', label: 'claude-3-7-sonnet-20250219', tokens: 400_000, estimatedCostUsd: 5.76 }
  ]
}

const expand = (frame: HTMLElement) => {
  frame.querySelector<HTMLElement>('[data-slot="collapsible-trigger"]')?.click()
}

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()))

const expandAndPickCost = async (frame: HTMLElement): Promise<void> => {
  expand(frame)
  await nextFrame()
  // The metric switch is the second tab after the drilldown opens.
  frame.querySelectorAll<HTMLElement>('[role="tab"]')[1]?.click()
}

export const collapsed = defineFixture({
  width: 460,
  render: () => (
    <ProviderUsageRow provider={baseProvider} totalTokens={12_400_000} onEnable={() => {}} />
  )
})

export const modelsExpanded = defineFixture({
  width: 460,
  render: () => (
    <ProviderUsageRow provider={baseProvider} totalTokens={12_400_000} onEnable={() => {}} />
  ),
  interact: expand
})

export const modelsCostMetric = defineFixture({
  width: 460,
  render: () => (
    <ProviderUsageRow provider={baseProvider} totalTokens={12_400_000} onEnable={() => {}} />
  ),
  interact: expandAndPickCost
})

export const disabledProvider = defineFixture({
  width: 460,
  render: () => (
    <ProviderUsageRow
      provider={{ ...baseProvider, enabled: false, isScanning: false }}
      totalTokens={12_400_000}
      onEnable={() => {}}
    />
  )
})

const breakdownRows = [
  {
    key: 'sonnet',
    label: 'claude-sonnet-4-5',
    tokens: 5_200_000,
    sessions: 30,
    eventsOrTurns: 410
  },
  { key: 'haiku', label: 'claude-haiku-4', tokens: 2_100_000, sessions: 14, eventsOrTurns: 120 },
  { key: 'opus', label: 'claude-opus-4-1', tokens: 1_400_000, sessions: 4, eventsOrTurns: 62 },
  { key: 'older', label: 'claude-3-7-sonnet', tokens: 900_000, sessions: 3, eventsOrTurns: 40 },
  { key: 'legacy', label: 'claude-3-5-sonnet', tokens: 600_000, sessions: 2, eventsOrTurns: 22 },
  { key: 'tiny-1', label: 'claude-3-haiku', tokens: 180_000, sessions: 1, eventsOrTurns: 8 },
  { key: 'tiny-2', label: 'claude-instant', tokens: 60_000, sessions: 1, eventsOrTurns: 3 }
]

export const breakdownSection = defineFixture({
  width: 420,
  render: () => (
    <UsageBreakdownSection
      title="By model"
      topLabel="Top model:"
      topValue="claude-sonnet-4-5"
      rows={breakdownRows}
      eventsOrTurns="turns"
    />
  )
})

export const breakdownOtherExpanded = defineFixture({
  width: 420,
  render: () => (
    <UsageBreakdownSection
      title="By model"
      topLabel="Top model:"
      topValue="claude-sonnet-4-5"
      rows={breakdownRows}
      eventsOrTurns="turns"
    />
  ),
  interact: (frame) => {
    frame.querySelector<HTMLElement>('[data-slot="collapsible-trigger"]')?.click()
  }
})
