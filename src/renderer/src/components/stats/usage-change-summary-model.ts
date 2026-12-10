import { getRecentUsageDays } from './usage-overview-daily-series'
import type {
  UsageOverviewDailyPoint,
  UsageProviderId,
  UsageProviderOverview
} from './usage-overview-types'

export type UsageChangeWindowDays = 7 | 30

export type UsageChangeSeries = {
  current: number[]
  prior: number[]
}

export type UsageChangeWindow = {
  startDay: string
  endDay: string
  days: string[]
  totalTokens: number
  activeDays: number
  series: number[]
}

export type UsageChangeProviderRow = {
  id: UsageProviderId
  label: string
  currentTokens: number
  priorTokens: number
  series: UsageChangeSeries
  deltaTokens: number
  /** Null when the prior window is empty; the absolute delta still holds. */
  deltaPercent: number | null
  hasNewActivity: boolean
  /** False while a provider has no scanned data or its last scan failed. */
  comparable: boolean
  scanning: boolean
  scanError: string | null
}

export type UsageChangeCoverage = {
  scanning: UsageProviderId[]
  failed: { id: UsageProviderId; label: string; error: string }[]
  unscanned: UsageProviderId[]
  partialPricing: UsageProviderId[]
}

export type UsageChangeSummary = {
  windowDays: UsageChangeWindowDays
  current: UsageChangeWindow
  prior: UsageChangeWindow
  totalDeltaTokens: number
  totalDeltaPercent: number | null
  totalHasNewActivity: boolean
  activeDaysDelta: number
  includesInProgressToday: boolean
  todayDay: string
  providerRows: UsageChangeProviderRow[]
  coverage: UsageChangeCoverage
}

const PROVIDER_TOKEN_KEY = {
  claude: 'claudeTokens',
  codex: 'codexTokens',
  opencode: 'openCodeTokens',
  muse: 'museTokens'
} as const

function shiftLocalDays(date: Date, days: number): Date {
  const shifted = new Date(date)
  shifted.setDate(shifted.getDate() + days)
  return shifted
}

function countActiveDays(days: UsageOverviewDailyPoint[]): number {
  return days.filter((day) => day.totalTokens > 0).length
}

function deltaPercent(current: number, prior: number): number | null {
  return prior > 0 ? ((current - prior) / prior) * 100 : null
}

function buildWindow(
  daily: UsageOverviewDailyPoint[],
  dayCount: number,
  anchorDate: Date
): UsageOverviewDailyPoint[] {
  return getRecentUsageDays(daily, dayCount, anchorDate)
}

function toWindow(days: UsageOverviewDailyPoint[]): UsageChangeWindow {
  return {
    startDay: days[0]?.day ?? '',
    endDay: days.at(-1)?.day ?? '',
    days: days.map((day) => day.day),
    totalTokens: days.reduce((sum, day) => sum + day.totalTokens, 0),
    activeDays: countActiveDays(days),
    series: days.map((day) => day.totalTokens)
  }
}

function providerSeries(days: UsageOverviewDailyPoint[], id: UsageProviderId): number[] {
  return days.map((day) => day[PROVIDER_TOKEN_KEY[id]])
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

function buildProviderRows(
  providers: UsageProviderOverview[],
  currentDays: UsageOverviewDailyPoint[],
  priorDays: UsageOverviewDailyPoint[]
): UsageChangeProviderRow[] {
  return providers
    .filter(
      (provider) =>
        provider.hasData ||
        provider.enabled ||
        currentDays.some((day) => day[PROVIDER_TOKEN_KEY[provider.id]] > 0) ||
        priorDays.some((day) => day[PROVIDER_TOKEN_KEY[provider.id]] > 0)
    )
    .map((provider) => {
      const current = providerSeries(currentDays, provider.id)
      const prior = providerSeries(priorDays, provider.id)
      const currentTokens = sum(current)
      const priorTokens = sum(prior)
      const observed = provider.hasData || currentTokens > 0 || priorTokens > 0
      return {
        id: provider.id,
        label: provider.label,
        currentTokens,
        priorTokens,
        series: { current, prior },
        deltaTokens: currentTokens - priorTokens,
        deltaPercent: deltaPercent(currentTokens, priorTokens),
        hasNewActivity: priorTokens === 0 && currentTokens > 0,
        comparable: observed && !provider.lastScanError,
        scanning: provider.enabled && provider.isScanning,
        scanError: provider.lastScanError
      }
    })
}

function buildCoverage(providers: UsageProviderOverview[]): UsageChangeCoverage {
  const coverage: UsageChangeCoverage = {
    scanning: [],
    failed: [],
    unscanned: [],
    partialPricing: []
  }
  for (const provider of providers) {
    if (provider.isScanning) {
      coverage.scanning.push(provider.id)
    }
    if (provider.lastScanError) {
      coverage.failed.push({
        id: provider.id,
        label: provider.label,
        error: provider.lastScanError
      })
    }
    if (provider.enabled && !provider.hasData && !provider.isScanning && !provider.lastScanError) {
      coverage.unscanned.push(provider.id)
    }
    if (provider.hasPartialCost && (provider.totalTokens > 0 || provider.enabled)) {
      coverage.partialPricing.push(provider.id)
    }
  }
  return coverage
}

export function buildUsageChangeSummary(
  daily: UsageOverviewDailyPoint[],
  overview: { providers: UsageProviderOverview[] },
  windowDays: UsageChangeWindowDays,
  anchorDate: Date = new Date(),
  now: Date = new Date()
): UsageChangeSummary {
  const anchor = new Date(anchorDate)
  anchor.setHours(0, 0, 0, 0)
  const currentDays = buildWindow(daily, windowDays, anchor)
  const priorDays = buildWindow(daily, windowDays, shiftLocalDays(anchor, -windowDays))
  const current = toWindow(currentDays)
  const prior = toWindow(priorDays)
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)

  return {
    windowDays,
    current,
    prior,
    totalDeltaTokens: current.totalTokens - prior.totalTokens,
    totalDeltaPercent: deltaPercent(current.totalTokens, prior.totalTokens),
    totalHasNewActivity: prior.totalTokens === 0 && current.totalTokens > 0,
    activeDaysDelta: current.activeDays - prior.activeDays,
    // Why: the current window ends today, whose bucket keeps growing until midnight.
    includesInProgressToday: anchor.getTime() === today.getTime(),
    todayDay: current.endDay,
    providerRows: buildProviderRows(overview.providers, currentDays, priorDays),
    coverage: buildCoverage(overview.providers)
  }
}
