import type { Translate } from '@/i18n/use-translate'
import { formatCost, formatTokens } from './usage-formatters'
import type { UsageMultiMetricKey, UsageMultiMetricRawValues } from './usage-multi-metric-model'

export type UsageMultiMetricSeriesStyle = {
  stroke: string
  dash?: string
  width: number
}

export const USAGE_MULTI_METRIC_STYLE: Record<UsageMultiMetricKey, UsageMultiMetricSeriesStyle> = {
  total: { stroke: 'stroke-foreground', width: 2 },
  cached: { stroke: 'stroke-muted-foreground', dash: '5 3', width: 1.75 },
  sessions: { stroke: 'stroke-foreground/60', dash: '2 2', width: 1.5 },
  cost: { stroke: 'stroke-foreground/50', dash: '6 2 2 2', width: 1.5 }
}

export function usageMultiMetricLabel(key: UsageMultiMetricKey, t: Translate): string {
  switch (key) {
    case 'total':
      return t('components.stats.usageMultiMetric.total', 'Total tokens')
    case 'cached':
      return t('components.stats.usageMultiMetric.cached', 'Cached tokens')
    case 'sessions':
      return t('components.stats.usageMultiMetric.sessions', 'Active sessions')
    case 'cost':
      return t('components.stats.usageMultiMetric.cost', 'Est. cost')
  }
}

/** Missing per-day values render as a dash; a zero would claim the day was measured. */
export function formatUsageMultiMetricValue(
  key: UsageMultiMetricKey,
  raw: UsageMultiMetricRawValues,
  intlLocale: string,
  tokensUnit: string
): string {
  switch (key) {
    case 'total':
      return `${formatTokens(raw.total, intlLocale)} ${tokensUnit}`
    case 'cached':
      return raw.cached === null ? '—' : `${formatTokens(raw.cached, intlLocale)} ${tokensUnit}`
    case 'sessions':
      return raw.sessions === null ? '—' : raw.sessions.toLocaleString(intlLocale)
    case 'cost':
      return formatCost(raw.cost)
  }
}

export function formatUsageMultiMetricDay(day: string, intlLocale: string): string {
  const parsed = new Date(`${day}T12:00:00`)
  if (Number.isNaN(parsed.getTime())) {
    return day
  }
  return parsed.toLocaleDateString(intlLocale, { month: 'short', day: 'numeric' })
}
