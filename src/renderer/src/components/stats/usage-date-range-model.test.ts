import { describe, expect, it } from 'vitest'
import {
  ALL_USAGE_DATES,
  buildUsageWindow,
  clampUsageDateRange,
  getUsageDateBounds,
  pickUsageDay,
  usagePresetRange
} from './usage-date-range-model'
import { buildUsageOverview } from './usage-overview-model'
import type { UsageOverviewInput } from './usage-overview-types'

const today = new Date(2026, 10, 4)
const bounds = { minDay: '2026-10-01', maxDay: '2026-10-14' }

function usageInput(): UsageOverviewInput {
  return {
    claude: {
      scanState: null,
      summary: {
        scope: 'all',
        range: 'all',
        sessions: 3,
        turns: 12,
        zeroCacheReadTurns: 0,
        inputTokens: 70,
        outputTokens: 40,
        cacheReadTokens: 30,
        cacheWriteTokens: 10,
        cacheReuseRate: null,
        estimatedCostUsd: 0.25,
        hasAnyClaudeData: true,
        hasUnpricedModels: false,
        topModel: null,
        topProject: null
      },
      daily: [
        {
          day: '2026-10-01',
          inputTokens: 60,
          outputTokens: 20,
          cacheReadTokens: 25,
          cacheWriteTokens: 5
        },
        {
          day: '2026-10-09',
          inputTokens: 10,
          outputTokens: 20,
          cacheReadTokens: 5,
          cacheWriteTokens: 5
        }
      ]
    },
    codex: {
      scanState: null,
      summary: null,
      daily: [
        {
          day: '2026-10-14',
          inputTokens: 24,
          outputTokens: 36,
          cachedInputTokens: 20,
          reasoningOutputTokens: 5,
          totalTokens: 60
        }
      ]
    },
    opencode: { scanState: null, summary: null, daily: [] },
    muse: { scanState: null, summary: null, daily: [] }
  }
}

function windowForLastWeek() {
  const input = usageInput()
  return buildUsageWindow(buildUsageOverview(input), input, usagePresetRange('7d', bounds), today)
}

describe('usage date range', () => {
  it('normalizes a second click before the pending start', () => {
    const pending = pickUsageDay(ALL_USAGE_DATES, '2026-10-14', bounds)
    expect(pending).toEqual({ preset: 'custom', startDay: '2026-10-14', endDay: null })
    expect(pickUsageDay(pending, '2026-10-10', bounds)).toEqual({
      preset: 'custom',
      startDay: '2026-10-10',
      endDay: '2026-10-14'
    })
  })

  it('anchors seven inclusive local days to the last available day', () => {
    const dateBounds = getUsageDateBounds(buildUsageOverview(usageInput()).daily, today)
    expect(usagePresetRange('7d', dateBounds)).toEqual({
      preset: '7d',
      startDay: '2026-10-08',
      endDay: '2026-10-14'
    })
    const { heatmapDays } = windowForLastWeek()
    expect(heatmapDays.map((point) => point.day)).toEqual([
      '2026-10-08',
      '2026-10-09',
      '2026-10-10',
      '2026-10-11',
      '2026-10-12',
      '2026-10-13',
      '2026-10-14'
    ])
  })

  it('clamps a stale range and clears it when there are no daily records', () => {
    const custom = { preset: 'custom', startDay: '2026-09-29', endDay: '2026-10-16' } as const
    expect(clampUsageDateRange(custom, bounds)).toEqual({
      preset: 'custom',
      startDay: '2026-10-01',
      endDay: '2026-10-14'
    })
    const emptyBounds = getUsageDateBounds([], today)
    expect(clampUsageDateRange(custom, emptyBounds)).toEqual(ALL_USAGE_DATES)
    expect(pickUsageDay(ALL_USAGE_DATES, '2026-10-15', bounds)).toEqual(ALL_USAGE_DATES)
    expect(usagePresetRange('7d', emptyBounds)).toEqual({
      preset: '7d',
      startDay: '2026-10-29',
      endDay: '2026-11-04'
    })
  })

  it('slices token totals, mix, active days and peak day without using summary metrics', () => {
    const { overview } = windowForLastWeek()
    expect(overview.daily.map((point) => point.totalTokens)).toEqual([40, 60])
    expect(overview.totalTokens).toBe(100)
    expect(overview.providers.map((provider) => provider.totalTokens)).toEqual([40, 60, 0, 0])
    expect(overview.activeDays).toBe(2)
    expect(overview.bestDay?.day).toBe('2026-10-14')
    expect(overview.cacheShare).toBeCloseTo(30 / 44)
    expect(overview.reasoningTokens).toBe(5)
  })

  it('identifies retained summary-only metrics for a slice', () => {
    const { windowNote, overview } = windowForLastWeek()
    expect(windowNote).toEqual({ fullScanCost: true, fullScanProviderDetails: true })
    expect(overview.estimatedCostUsd).toBe(0.25)
    expect(overview.sessions).toBe(3)
  })
})
