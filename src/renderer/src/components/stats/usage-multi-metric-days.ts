import type { UsageOverviewInput } from './usage-overview-types'
import type { UsageMultiMetricDayInput } from './usage-multi-metric-model'

export type UsageMultiMetricSources = Pick<
  UsageOverviewInput,
  'claude' | 'codex' | 'opencode' | 'muse'
>

export type UsageMultiMetricDays = {
  days: UsageMultiMetricDayInput[]
  hasSessionDays: boolean
  hasCostDays: boolean
}

type DayTotals = {
  totalTokens: number
  cachedTokens: number
}

const DEFAULT_DAY_LIMIT = 30

function claudeTotals(entry: UsageMultiMetricSources['claude']['daily'][number]): DayTotals {
  return {
    totalTokens:
      entry.inputTokens + entry.outputTokens + entry.cacheReadTokens + entry.cacheWriteTokens,
    cachedTokens: entry.cacheReadTokens + entry.cacheWriteTokens
  }
}

function agentTotals(
  entry:
    | UsageMultiMetricSources['codex']['daily'][number]
    | UsageMultiMetricSources['opencode']['daily'][number]
    | UsageMultiMetricSources['muse']['daily'][number]
): DayTotals {
  return { totalTokens: entry.totalTokens, cachedTokens: entry.cachedInputTokens }
}

function addDay(byDay: Map<string, DayTotals>, day: string, totals: DayTotals): void {
  const current = byDay.get(day) ?? { totalTokens: 0, cachedTokens: 0 }
  current.totalTokens += Number.isFinite(totals.totalTokens) ? totals.totalTokens : 0
  current.cachedTokens += Number.isFinite(totals.cachedTokens) ? totals.cachedTokens : 0
  byDay.set(day, current)
}

/**
 * Why: provider snapshots only carry cost and session counts for the whole scan range,
 * so per-day values stay null instead of being prorated into invented numbers.
 */
export function buildUsageMultiMetricDays(
  sources: UsageMultiMetricSources,
  range: { startDay: string | null; endDay: string | null } = { startDay: null, endDay: null },
  limit: number = DEFAULT_DAY_LIMIT
): UsageMultiMetricDays {
  const byDay = new Map<string, DayTotals>()
  for (const entry of sources.claude.daily) {
    addDay(byDay, entry.day, claudeTotals(entry))
  }
  for (const provider of [sources.codex, sources.opencode, sources.muse]) {
    for (const entry of provider.daily) {
      addDay(byDay, entry.day, agentTotals(entry))
    }
  }
  const { startDay, endDay } = range
  const days = [...byDay.entries()]
    .filter(
      ([day]) => (!startDay || day >= startDay) && (!endDay || day <= endDay) && startDay !== endDay
    )
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-Math.max(1, limit))
    .map(([day, totals]) => ({
      day,
      totalTokens: totals.totalTokens,
      cachedTokens: totals.cachedTokens,
      activeSessions: null,
      estimatedCostUsd: null
    }))
  return {
    days,
    hasSessionDays: days.some((day) => day.activeSessions !== null),
    hasCostDays: days.some((day) => day.estimatedCostUsd !== null)
  }
}
