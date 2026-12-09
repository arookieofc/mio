import { describe, expect, it } from 'vitest'
import { buildUsageTokenFlow, getUsageTokenFlowAvailability } from './usage-token-flow-model'
import type { UsageProviderOverview } from './usage-overview-types'

function provider(
  id: UsageProviderOverview['id'],
  overrides: Partial<UsageProviderOverview> = {}
): UsageProviderOverview {
  return {
    id,
    label: id,
    enabled: true,
    isScanning: false,
    hasData: true,
    lastScanCompletedAt: null,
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

const claude = provider('claude', {
  label: 'Claude',
  totalTokens: 1_000,
  newInputTokens: 200,
  cacheTokens: 600,
  outputTokens: 200,
  estimatedCostUsd: 4,
  models: [
    { key: 'opus', label: 'Opus', tokens: 600, estimatedCostUsd: 3 },
    { key: 'sonnet', label: 'Sonnet', tokens: 400, estimatedCostUsd: 1 }
  ]
})

const codex = provider('codex', {
  label: 'Codex',
  totalTokens: 500,
  newInputTokens: 100,
  cacheTokens: 300,
  outputTokens: 100,
  estimatedCostUsd: 2,
  models: [{ key: 'gpt', label: 'GPT', tokens: 500, estimatedCostUsd: 2 }]
})

describe('buildUsageTokenFlow', () => {
  it('preserves provider, model, and category totals for tokens', () => {
    const flow = buildUsageTokenFlow([claude, codex], 'tokens')

    expect(flow.totalValue).toBe(1_500)
    expect(flow.isEmpty).toBe(false)
    expect(flow.columns[0].map((node) => node.value)).toEqual([1_000, 500])
    expect(flow.columns[2].map((node) => node.value)).toEqual([300, 900, 300])

    const providerModelLinks = flow.links.filter((link) => link.source.startsWith('provider:'))
    expect(providerModelLinks.reduce((sum, link) => sum + link.value, 0)).toBe(1_500)
    const modelCategoryLinks = flow.links.filter((link) => link.source.startsWith('model:'))
    expect(modelCategoryLinks.reduce((sum, link) => sum + link.value, 0)).toBe(1_500)
    for (const modelNode of flow.columns[1]) {
      const categoryTotal = modelCategoryLinks
        .filter((link) => link.source === modelNode.id)
        .reduce((sum, link) => sum + link.value, 0)
      expect(categoryTotal).toBe(modelNode.value)
    }
  })

  it('drops zero-valued providers and models instead of drawing empty ribbons', () => {
    const empty = provider('muse', { label: 'Muse' })
    const noModels = provider('opencode', {
      label: 'OpenCode',
      totalTokens: 125,
      newInputTokens: 25,
      cacheTokens: 50,
      outputTokens: 50,
      models: [
        { key: 'zero', label: 'Zero', tokens: 0, estimatedCostUsd: null },
        { key: 'partial', label: 'Partial', tokens: 100, estimatedCostUsd: null }
      ]
    })
    const flow = buildUsageTokenFlow([empty, noModels], 'tokens')

    expect(flow.nodes.every((node) => node.value > 0)).toBe(true)
    expect(flow.links.every((link) => link.value > 0 && link.path.length > 0)).toBe(true)
    expect(flow.nodes.some((node) => node.label === 'Zero')).toBe(false)
    // The unreported remainder keeps every provider token accounted for.
    const unreported = flow.nodes.find((node) => node.kind === 'unreported-models')
    expect(unreported?.value).toBe(25)
    expect(flow.nodes.find((node) => node.id === 'provider:opencode')?.value).toBe(125)
  })

  it('caps the model column and folds omitted models into an honest other node', () => {
    const modelTokens = [1_000, 900, 800, 700, 600, 500, 400, 300, 200]
    const manyModels = modelTokens.map((tokens, index) => ({
      key: `model-${index}`,
      label: `Model ${index}`,
      tokens,
      estimatedCostUsd: 1
    }))
    const flow = buildUsageTokenFlow(
      [
        provider('claude', {
          label: 'Claude',
          totalTokens: 5_400,
          newInputTokens: 5_400,
          models: manyModels
        })
      ],
      'tokens'
    )

    const modelNodes = flow.columns[1]
    expect(modelNodes.filter((node) => node.kind === 'model')).toHaveLength(5)
    const other = modelNodes.find((node) => node.kind === 'other-models')
    expect(other?.count).toBe(4)
    expect(other?.value).toBe(1_400)
    expect(flow.links.reduce((sum, link) => sum + link.value, 0)).toBeGreaterThan(0)
  })

  it('keeps cost flows to the provider and model columns and omits unpriced providers', () => {
    const muse = provider('muse', {
      label: 'Muse',
      totalTokens: 800,
      newInputTokens: 800,
      estimatedCostUsd: null,
      models: [{ key: 'mystery', label: 'Mystery', tokens: 800, estimatedCostUsd: null }]
    })
    const flow = buildUsageTokenFlow([claude, muse], 'cost')

    expect(flow.totalValue).toBe(4)
    expect(flow.columns[2]).toHaveLength(0)
    expect(flow.nodes.some((node) => node.category !== undefined)).toBe(false)
    expect(
      flow.links.every(
        (link) => link.target.startsWith('model:') || link.target.startsWith('other:')
      )
    ).toBe(true)
    expect(flow.links.reduce((sum, link) => sum + link.value, 0)).toBe(4)
    expect(flow.links.every((link) => link.apportioned === false)).toBe(true)
  })

  it('keeps every ribbon inside the chart and finite', () => {
    const flow = buildUsageTokenFlow([claude, codex], 'tokens')

    expect(flow.height).toBeGreaterThan(0)
    for (const node of flow.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0)
      expect(node.x + node.width).toBeLessThanOrEqual(720)
      expect(node.y).toBeGreaterThanOrEqual(0)
      expect(node.y + node.height).toBeLessThanOrEqual(flow.height)
      expect(Number.isFinite(node.height)).toBe(true)
    }
    for (const link of flow.links) {
      expect(link.path).toMatch(/^M /)
      expect(link.path).not.toContain('NaN')
      expect(link.path).not.toContain('Infinity')
    }
  })

  it('reports availability without inventing an unpriced cost flow', () => {
    const availability = getUsageTokenFlowAvailability([
      claude,
      provider('muse', { label: 'Muse', totalTokens: 10, newInputTokens: 10 })
    ])

    expect(availability).toEqual({ hasTokens: true, hasCost: true, unpricedProviderCount: 1 })
    expect(getUsageTokenFlowAvailability([])).toEqual({
      hasTokens: false,
      hasCost: false,
      unpricedProviderCount: 0
    })
  })
})
