import { describe, expect, it } from 'vitest'
import { buildUsageChangeSummary } from './usage-change-summary-model'
import type { UsageOverviewDailyPoint, UsageProviderOverview } from './usage-overview-types'

const NOW = new Date('2026-12-08T10:00:00')

function day(offsetFromToday: number): string {
  const date = new Date(NOW)
  date.setDate(NOW.getDate() - offsetFromToday)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`
}

function daily(
  offsetFromToday: number,
  tokens: Partial<Record<'claude' | 'codex', number>>
): UsageOverviewDailyPoint {
  const claudeTokens = tokens.claude ?? 0
  const codexTokens = tokens.codex ?? 0
  return {
    day: day(offsetFromToday),
    totalTokens: claudeTokens + codexTokens,
    claudeTokens,
    codexTokens,
    openCodeTokens: 0,
    museTokens: 0,
    intensity: 0
  }
}

function provider(
  overrides: Partial<UsageProviderOverview> & Pick<UsageProviderOverview, 'id'>
): UsageProviderOverview {
  return {
    ...overrides,
    label: overrides.label ?? overrides.id,
    enabled: overrides.enabled ?? true,
    isScanning: overrides.isScanning ?? false,
    hasData: overrides.hasData ?? true,
    lastScanCompletedAt: overrides.lastScanCompletedAt ?? null,
    lastScanError: overrides.lastScanError ?? null,
    sessions: overrides.sessions ?? 0,
    activityLabel: overrides.activityLabel ?? 'events',
    activityCount: overrides.activityCount ?? 0,
    totalTokens: overrides.totalTokens ?? 0,
    newInputTokens: overrides.newInputTokens ?? 0,
    outputTokens: overrides.outputTokens ?? 0,
    cacheTokens: overrides.cacheTokens ?? 0,
    reasoningTokens: overrides.reasoningTokens ?? 0,
    estimatedCostUsd: overrides.estimatedCostUsd ?? null,
    hasPartialCost: overrides.hasPartialCost ?? false,
    topModel: overrides.topModel ?? null,
    topProject: overrides.topProject ?? null,
    activeDays: overrides.activeDays ?? 0,
    models: overrides.models ?? []
  }
}

describe('buildUsageChangeSummary', () => {
  it('slices the current and prior windows from local calendar days', () => {
    const series = [
      daily(0, { claude: 100 }),
      daily(3, { claude: 40 }),
      daily(6, { claude: 20 }),
      daily(7, { claude: 1_000 }),
      daily(13, { claude: 500 }),
      daily(14, { claude: 9_999 })
    ]
    const overview = { providers: [provider({ id: 'claude' })] }

    const summary = buildUsageChangeSummary(series, overview, 7, NOW, NOW)

    expect(summary.current.days).toHaveLength(7)
    expect(summary.current.startDay).toBe(day(6))
    expect(summary.current.endDay).toBe(day(0))
    expect(summary.current.totalTokens).toBe(160)
    expect(summary.current.activeDays).toBe(3)
    expect(summary.current.series).toEqual([20, 0, 0, 40, 0, 0, 100])

    expect(summary.prior.startDay).toBe(day(13))
    expect(summary.prior.endDay).toBe(day(7))
    expect(summary.prior.totalTokens).toBe(1_500)
    expect(summary.prior.activeDays).toBe(2)

    expect(summary.totalDeltaTokens).toBe(-1_340)
    expect(summary.totalDeltaPercent).toBeCloseTo((-1_340 / 1_500) * 100)
  })

  it('switches to 30-day windows without leaking older days', () => {
    const series = [
      daily(0, { claude: 5 }),
      daily(29, { claude: 10 }),
      daily(30, { claude: 100 }),
      daily(59, { claude: 50 }),
      daily(60, { claude: 1_000 })
    ]
    const summary = buildUsageChangeSummary(
      series,
      { providers: [provider({ id: 'claude' })] },
      30,
      NOW,
      NOW
    )

    expect(summary.current.days).toHaveLength(30)
    expect(summary.current.totalTokens).toBe(15)
    expect(summary.prior.days).toHaveLength(30)
    expect(summary.prior.totalTokens).toBe(150)
    expect(summary.providerRows[0]?.series.current).toHaveLength(30)
    expect(summary.providerRows[0]?.series.prior).toHaveLength(30)
  })

  it('reports absolute growth instead of a percentage when the prior window is zero', () => {
    const summary = buildUsageChangeSummary(
      [daily(0, { claude: 420 }), daily(20, { claude: 80 })],
      { providers: [provider({ id: 'claude' })] },
      7,
      NOW,
      NOW
    )

    expect(summary.prior.totalTokens).toBe(0)
    expect(summary.totalDeltaTokens).toBe(420)
    expect(summary.totalDeltaPercent).toBeNull()
    expect(summary.totalHasNewActivity).toBe(true)
    expect(summary.providerRows[0]?.deltaPercent).toBeNull()
    expect(summary.providerRows[0]?.hasNewActivity).toBe(true)
    expect(Number.isFinite(summary.totalDeltaTokens)).toBe(true)
  })

  it('keeps an empty series comparable and quiet', () => {
    const summary = buildUsageChangeSummary(
      [],
      { providers: [provider({ id: 'claude', hasData: false })] },
      7,
      NOW,
      NOW
    )

    expect(summary.current.totalTokens).toBe(0)
    expect(summary.prior.totalTokens).toBe(0)
    expect(summary.current.series).toEqual([0, 0, 0, 0, 0, 0, 0])
    expect(summary.totalDeltaPercent).toBeNull()
    expect(summary.totalHasNewActivity).toBe(false)
    expect(summary.providerRows).toHaveLength(1)
    expect(summary.providerRows[0]).toMatchObject({
      currentTokens: 0,
      priorTokens: 0,
      comparable: false,
      deltaPercent: null
    })
  })

  it('flags a window that still contains the in-progress today bucket', () => {
    const series = [daily(0, { claude: 30 }), daily(20, { claude: 60 })]

    const today = buildUsageChangeSummary(
      series,
      { providers: [provider({ id: 'claude' })] },
      7,
      NOW,
      NOW
    )
    const past = new Date(NOW)
    past.setDate(past.getDate() - 3)
    const historical = buildUsageChangeSummary(
      series,
      { providers: [provider({ id: 'claude' })] },
      7,
      past,
      NOW
    )

    expect(today.includesInProgressToday).toBe(true)
    expect(today.todayDay).toBe(day(0))
    expect(historical.includesInProgressToday).toBe(false)
  })

  it('derives provider rows from observed or enabled providers only', () => {
    const series = [daily(0, { claude: 90, codex: 10 }), daily(8, { claude: 60 })]
    const summary = buildUsageChangeSummary(
      series,
      {
        providers: [
          provider({ id: 'claude' }),
          provider({ id: 'codex' }),
          provider({ id: 'opencode', enabled: false, hasData: false }),
          provider({
            id: 'muse',
            enabled: false,
            hasData: true,
            lastScanError: 'Muse logs unreadable'
          })
        ]
      },
      7,
      NOW,
      NOW
    )

    expect(summary.providerRows.map((row) => row.id)).toEqual(['claude', 'codex', 'muse'])
    const [claude, codex, muse] = summary.providerRows
    expect(claude).toMatchObject({
      currentTokens: 90,
      priorTokens: 60,
      deltaTokens: 30,
      hasNewActivity: false,
      comparable: true
    })
    expect(codex).toMatchObject({
      currentTokens: 10,
      priorTokens: 0,
      deltaPercent: null,
      hasNewActivity: true
    })
    expect(muse).toMatchObject({ comparable: false, scanError: 'Muse logs unreadable' })
    expect(summary.coverage.failed).toEqual([
      { id: 'muse', label: 'muse', error: 'Muse logs unreadable' }
    ])
  })

  it('surfaces scanning, unscanned, and partial-pricing coverage', () => {
    const summary = buildUsageChangeSummary(
      [daily(0, { claude: 10 })],
      {
        providers: [
          provider({ id: 'claude', isScanning: true, hasPartialCost: true }),
          provider({ id: 'codex', enabled: true, hasData: false }),
          provider({ id: 'opencode', enabled: false, hasData: false })
        ]
      },
      7,
      NOW,
      NOW
    )

    expect(summary.coverage.scanning).toEqual(['claude'])
    expect(summary.coverage.unscanned).toEqual(['codex'])
    expect(summary.coverage.partialPricing).toEqual(['claude'])
  })
})
