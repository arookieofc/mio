import { defineFixture } from '../../../component-fixtures/component-fixture'
import { makeRunUsage } from '../automations-page-fixtures'
import { AutomationRunCostBreakdown } from './AutomationRunCostBreakdown'

function renderBreakdown(
  usage: Parameters<typeof AutomationRunCostBreakdown>[0]['usage'],
  width: number
) {
  return (
    <div className="bg-background p-4 text-foreground" style={{ width }}>
      <AutomationRunCostBreakdown usage={usage} />
    </div>
  )
}

const pricedUsage = makeRunUsage({
  inputTokens: 118_400,
  outputTokens: 21_600,
  cacheReadTokens: 240_000,
  cacheWriteTokens: 12_000,
  reasoningOutputTokens: 8_000,
  totalTokens: 400_000,
  estimatedCostUsd: 1.24
})

const tokenOnlyUsage = makeRunUsage({
  inputTokens: 12_000,
  outputTokens: 3_400,
  cacheReadTokens: 0,
  cacheWriteTokens: null,
  reasoningOutputTokens: null,
  totalTokens: 15_400,
  estimatedCostUsd: null,
  estimatedCostSource: null
})

export const pricedWide = defineFixture({
  width: 720,
  render: () => renderBreakdown(pricedUsage, 688)
})

export const pricedNarrow = defineFixture({
  width: 360,
  render: () => renderBreakdown(pricedUsage, 328)
})

export const tokenOnly = defineFixture({
  width: 480,
  render: () => renderBreakdown(tokenOnlyUsage, 448)
})
