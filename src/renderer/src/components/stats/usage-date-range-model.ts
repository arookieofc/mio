import {
  formatLocalDay,
  getClaudeDailyTotal,
  getRecentUsageDays,
  getUsageIntensity
} from './usage-overview-daily-series'
import type {
  UsageOverviewDailyPoint,
  UsageOverviewInput,
  UsageOverviewModel
} from './usage-overview-types'

export type UsageDateRangePreset = 'all' | '7d' | '30d' | '90d' | 'custom'
export type UsageDateRange = {
  preset: UsageDateRangePreset
  startDay: string | null
  endDay: string | null
}
export type UsageDateBounds = { minDay: string | null; maxDay: string }

export const ALL_USAGE_DATES: UsageDateRange = { preset: 'all', startDay: null, endDay: null }
const PRESET_DAY_COUNTS = { '7d': 7, '30d': 30, '90d': 90 }
const RECENT_DAY_COUNT = 42
const MAX_HEATMAP_DAYS = 90

export function parseUsageDay(day: string): Date {
  return new Date(`${day}T00:00:00`)
}

export function getUsageDateBounds(
  daily: readonly UsageOverviewDailyPoint[],
  today: Date
): UsageDateBounds {
  // The daily series is sorted. Presets end at this host's latest recorded local day, or today.
  return {
    minDay: daily[0]?.day ?? null,
    maxDay: daily.at(-1)?.day ?? formatLocalDay(today)
  }
}

export function usagePresetRange(
  preset: Exclude<UsageDateRangePreset, 'custom'>,
  bounds: UsageDateBounds
): UsageDateRange {
  if (preset === 'all') {
    return ALL_USAGE_DATES
  }
  const start = parseUsageDay(bounds.maxDay)
  start.setDate(start.getDate() - PRESET_DAY_COUNTS[preset] + 1)
  return { preset, startDay: formatLocalDay(start), endDay: bounds.maxDay }
}

export function clampUsageDateRange(
  range: UsageDateRange,
  { minDay, maxDay }: UsageDateBounds
): UsageDateRange {
  if (range.preset !== 'custom') {
    return usagePresetRange(range.preset, { minDay, maxDay })
  }
  const { startDay, endDay } = range
  if (!minDay || !startDay || startDay > maxDay || (endDay ?? startDay) < minDay) {
    return ALL_USAGE_DATES
  }
  return {
    preset: 'custom',
    startDay: startDay < minDay ? minDay : startDay,
    endDay: endDay && endDay > maxDay ? maxDay : endDay
  }
}

export function pickUsageDay(
  range: UsageDateRange,
  day: string,
  { minDay, maxDay }: UsageDateBounds
): UsageDateRange {
  if (!minDay || day < minDay || day > maxDay) {
    return range
  }
  const pending = range.preset === 'custom' && !range.endDay ? range.startDay : null
  if (!pending) {
    return { preset: 'custom', startDay: day, endDay: null }
  }
  return day < pending
    ? { preset: 'custom', startDay: day, endDay: pending }
    : { preset: 'custom', startDay: pending, endDay: day }
}

type UsageWindow = {
  overview: UsageOverviewModel
  heatmapDays: UsageOverviewDailyPoint[]
  windowNote: { fullScanCost: boolean; fullScanProviderDetails: boolean } | null
}
type ProviderDaily = {
  [Provider in keyof UsageOverviewInput]: Pick<UsageOverviewInput[Provider], 'daily'>
}

function sumProviderWindow(
  id: keyof ProviderDaily,
  input: ProviderDaily,
  includes: (day: string) => boolean
) {
  const totals = {
    totalTokens: 0,
    newInputTokens: 0,
    outputTokens: 0,
    cacheTokens: 0,
    reasoningTokens: 0,
    activeDays: 0
  }
  for (const point of input[id].daily) {
    if (!includes(point.day)) {
      continue
    }
    const cache =
      'cachedInputTokens' in point
        ? point.cachedInputTokens
        : point.cacheReadTokens + point.cacheWriteTokens
    const total = 'totalTokens' in point ? point.totalTokens : getClaudeDailyTotal(point)
    totals.totalTokens += total
    totals.newInputTokens +=
      'cachedInputTokens' in point ? Math.max(point.inputTokens - cache, 0) : point.inputTokens
    totals.outputTokens += point.outputTokens
    totals.cacheTokens += cache
    totals.reasoningTokens += 'reasoningOutputTokens' in point ? point.reasoningOutputTokens : 0
    totals.activeDays += Number(total > 0)
  }
  return totals
}

export function buildUsageWindow(
  overview: UsageOverviewModel,
  input: ProviderDaily,
  range: Pick<UsageDateRange, 'startDay' | 'endDay'>,
  today: Date
): UsageWindow {
  const { startDay } = range
  if (!startDay) {
    return {
      overview,
      heatmapDays: getRecentUsageDays(overview.daily, RECENT_DAY_COUNT, today),
      windowNote: null
    }
  }
  const endDay = range.endDay ?? startDay
  const includes = (day: string): boolean => day >= startDay && day <= endDay
  const window = overview.daily.filter((point) => includes(point.day))
  let totalTokens = 0
  let activeDays = 0
  let bestDay: UsageOverviewDailyPoint | null = null
  for (const point of window) {
    totalTokens += point.totalTokens
    activeDays += Number(point.totalTokens > 0)
    if (point.totalTokens > (bestDay?.totalTokens ?? 0)) {
      bestDay = point
    }
  }
  const daily = window.map((point) => ({
    ...point,
    intensity: getUsageIntensity(point.totalTokens, bestDay?.totalTokens ?? 0)
  }))
  const providers = overview.providers.map((provider) => {
    const totals = sumProviderWindow(provider.id, input, includes)
    return { ...provider, ...totals, hasData: totals.activeDays > 0 }
  })
  const newInputTokens = providers.reduce((sum, provider) => sum + provider.newInputTokens, 0)
  const cacheTokens = providers.reduce((sum, provider) => sum + provider.cacheTokens, 0)
  const heatmapDays = getRecentUsageDays(daily, MAX_HEATMAP_DAYS, parseUsageDay(endDay)).filter(
    (point) => point.day >= startDay
  )
  // The daily buckets include the token mix. Costs, rankings and counts exist only in summaries.
  return {
    overview: {
      ...overview,
      providers,
      dataProviderCount: providers.filter((provider) => provider.hasData).length,
      hasAnyData: activeDays > 0,
      totalTokens,
      activeDays,
      bestDay: bestDay && { ...bestDay, intensity: 4 },
      daily,
      newInputTokens,
      cacheTokens,
      outputTokens: providers.reduce((sum, provider) => sum + provider.outputTokens, 0),
      reasoningTokens: providers.reduce((sum, provider) => sum + provider.reasoningTokens, 0),
      cacheShare:
        newInputTokens + cacheTokens > 0 ? cacheTokens / (newInputTokens + cacheTokens) : null
    },
    heatmapDays,
    windowNote: {
      fullScanCost: overview.estimatedCostUsd !== null,
      fullScanProviderDetails:
        overview.providers.some(
          (provider) =>
            provider.sessions || provider.activityCount || provider.topModel || provider.topProject
        ) || overview.estimatedCostUsd !== null
    }
  }
}
