import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Toggle } from '../ui/toggle'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatTokens } from './usage-formatters'
import { StatsSegmentedSwitch } from './StatsSegmentedSwitch'
import {
  bucketUsageDays,
  type UsageChartBucket,
  type UsageChartBucketKind
} from './usage-daily-chart-projection'

type UsageDailyTokenSeries<T> = {
  key: string
  label: string
  className: string
  value: (entry: T) => number
  // Defaults to `value`; lets a segment drawn as a part still report its provider total.
  tooltipValue?: (entry: T) => number
}

type UsageDailyTokenChartProps<T extends { day: string }> = {
  title: string
  description: string
  tokensLabel: string
  daily: T[]
  // Listed in legend order.
  series: UsageDailyTokenSeries<T>[]
  // Where the first series sits in each bar; keeps each provider's established stack order.
  firstSeriesAt: 'bottom' | 'top'
  // Provider-reported day total, shown while every series is visible.
  total: (entry: T) => number
}

const BUCKET_LIMIT = 10

function formatBucketRange(bucket: UsageChartBucket<unknown>): string {
  return bucket.startDay === bucket.endDay
    ? bucket.startDay
    : `${bucket.startDay.slice(5)}–${bucket.endDay.slice(5)}`
}

/** Axis labels stay short: a week shows its start day, the tooltip and table carry the full range. */
function formatBucketAxisLabel(bucket: UsageChartBucket<unknown>): string {
  return bucket.startDay.slice(5)
}

export function UsageDailyTokenChart<T extends { day: string }>({
  title,
  description,
  tokensLabel,
  daily,
  series,
  firstSeriesAt,
  total
}: UsageDailyTokenChartProps<T>): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<string>>(() => new Set())
  const [bucketKind, setBucketKind] = useState<UsageChartBucketKind>('day')
  const [tableOpen, setTableOpen] = useState(false)

  const buckets = useMemo(
    () => bucketUsageDays(daily, bucketKind).slice(-BUCKET_LIMIT),
    [daily, bucketKind]
  )
  const visibleSeries = series.filter((item) => !hiddenKeys.has(item.key))
  const isFiltered = hiddenKeys.size > 0
  const getVisibleTotal = (bucket: UsageChartBucket<T>): number =>
    bucket.entries.reduce(
      (sum, entry) =>
        sum + visibleSeries.reduce((acc, item) => acc + Math.max(0, item.value(entry)), 0),
      0
    )
  const getFullTotal = (bucket: UsageChartBucket<T>): number =>
    bucket.entries.reduce((sum, entry) => {
      const dayTotal = total(entry)
      return sum + (Number.isFinite(dayTotal) && dayTotal > 0 ? dayTotal : 0)
    }, 0)
  const visibleTotal = buckets.reduce((sum, bucket) => sum + getVisibleTotal(bucket), 0)
  const fullTotal = buckets.reduce((sum, bucket) => sum + getFullTotal(bucket), 0)
  const maxBucketTotal = Math.max(1, ...buckets.map(getVisibleTotal))

  const toggleSeries = (key: string): void => {
    setHiddenKeys((current) => {
      const next = new Set(current)
      if (!next.delete(key)) {
        next.add(key)
      }
      return next
    })
  }

  const isolateSeries = (key: string): void => {
    setHiddenKeys((current) => {
      const isSolo = current.size === series.length - 1 && !current.has(key)
      if (isSolo) {
        return new Set()
      }
      return new Set(series.filter((item) => item.key !== key).map((item) => item.key))
    })
  }

  return (
    <section className="rounded-lg border border-border/60 bg-card/40 p-4">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-foreground">{title}</h4>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        <StatsSegmentedSwitch
          value={bucketKind}
          ariaLabel={t('auto.components.stats.UsageDailyTokenChart.bucketAriaLabel', 'Group by')}
          onChange={setBucketKind}
          options={[
            {
              value: 'day',
              label: t('auto.components.stats.UsageDailyTokenChart.byDay', 'Day')
            },
            {
              value: 'week',
              label: t('auto.components.stats.UsageDailyTokenChart.byWeek', 'Week')
            }
          ]}
        />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-xs text-muted-foreground" data-testid="usage-chart-total">
          {isFiltered
            ? t(
                'auto.components.stats.UsageDailyTokenChart.filteredTotal',
                '{{shown}} shown from {{full}}; other series are hidden.',
                {
                  shown: formatTokens(visibleTotal, intlLocale),
                  full: formatTokens(fullTotal, intlLocale)
                }
              )
            : t(
                'auto.components.stats.UsageDailyTokenChart.fullTotal',
                '{{shown}} total across all series.',
                { shown: formatTokens(visibleTotal, intlLocale) }
              )}
        </p>
        {isFiltered ? (
          <button
            type="button"
            className="rounded text-xs font-medium text-foreground underline decoration-border underline-offset-2 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setHiddenKeys(new Set())}
          >
            {t('auto.components.stats.UsageDailyTokenChart.showAllSeries', 'Show all')}
          </button>
        ) : null}
      </div>

      {buckets.length === 0 ? (
        <div className="flex h-32 items-center justify-center rounded-md border border-dashed border-border/60 text-sm text-muted-foreground">
          {t('auto.components.stats.UsageDailyTokenChart.empty', 'No daily totals in this range.')}
        </div>
      ) : (
        <div>
          <div className="grid grid-flow-col auto-cols-fr gap-3">
            {buckets.map((bucket) => (
              <span
                key={bucket.key}
                className="truncate text-center text-2xs text-muted-foreground tabular-nums"
                title={formatBucketRange(bucket)}
              >
                {formatTokens(getVisibleTotal(bucket), intlLocale)}
              </span>
            ))}
          </div>
          <div className="relative mt-2 h-44">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex flex-col justify-between"
            >
              {[0, 1, 2].map((line) => (
                <span key={line} className="border-t border-dashed border-border/40" />
              ))}
            </div>
            <div className="relative grid h-full grid-flow-col auto-cols-fr items-end gap-3">
              {buckets.map((bucket) => (
                <div key={bucket.key} className="flex h-full min-w-0 justify-center">
                  <div className="flex h-full w-full max-w-14 items-end overflow-hidden rounded-t-md">
                    <div
                      className={`flex h-full w-full ${firstSeriesAt === 'bottom' ? 'flex-col-reverse' : 'flex-col justify-end'}`}
                    >
                      {visibleSeries.map((item) => {
                        const value = bucket.entries.reduce(
                          (sum, entry) => sum + Math.max(0, item.value(entry)),
                          0
                        )
                        const tooltipValue = bucket.entries.reduce(
                          (sum, entry) => sum + (item.tooltipValue?.(entry) ?? item.value(entry)),
                          0
                        )
                        return value > 0 ? (
                          <TooltipProvider key={item.key}>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <div
                                  className={`${item.className} opacity-85 transition-opacity hover:opacity-100 motion-reduce:transition-none`}
                                  style={{ height: `${(value / maxBucketTotal) * 100}%` }}
                                />
                              </TooltipTrigger>
                              <TooltipContent side="top" sideOffset={8}>
                                <div className="text-xs">
                                  <div>{formatBucketRange(bucket)}</div>
                                  <div>
                                    {item.label}: {tooltipValue.toLocaleString(intlLocale)}{' '}
                                    {tokensLabel}
                                  </div>
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        ) : null
                      })}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-1.5 grid grid-flow-col auto-cols-fr gap-3">
            {buckets.map((bucket) => (
              <span
                key={bucket.key}
                className="truncate text-center text-2xs text-muted-foreground"
              >
                {formatBucketAxisLabel(bucket)}
              </span>
            ))}
          </div>
          <div className="grid grid-flow-col auto-cols-fr gap-3">
            {buckets.map((bucket) => (
              <span
                key={bucket.key}
                className="truncate text-center text-3xs text-muted-foreground"
              >
                {bucket.isIncomplete
                  ? t('auto.components.stats.UsageDailyTokenChart.partial', 'partial')
                  : null}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {series.map((item) => {
          const isHidden = hiddenKeys.has(item.key)
          return (
            <TooltipProvider key={item.key}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Toggle
                    variant="chip"
                    size="xs"
                    pressed={!isHidden}
                    // Keep at least one type shown so the chart never collapses to empty 0 bars.
                    disabled={!isHidden && visibleSeries.length === 1}
                    onClick={(event) => {
                      if (event.shiftKey) {
                        isolateSeries(item.key)
                        return
                      }
                      toggleSeries(item.key)
                    }}
                  >
                    <span
                      className={`size-2 rounded-full ${item.className} ${isHidden ? 'opacity-30' : ''}`}
                    />
                    <span className={isHidden ? 'text-muted-foreground/70' : undefined}>
                      {item.label}
                    </span>
                  </Toggle>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={6}>
                  {t(
                    'auto.components.stats.UsageDailyTokenChart.seriesHint',
                    'Click to toggle; Shift-click to show only {{label}}.',
                    { label: item.label }
                  )}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          )
        })}
      </div>

      {buckets.length > 0 ? (
        <div className="mt-3 border-t border-border/60 pt-2">
          <Collapsible open={tableOpen} onOpenChange={setTableOpen}>
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex w-full items-center gap-1.5 rounded-md py-1 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                aria-expanded={tableOpen}
              >
                <ChevronRight
                  className={`size-3.5 transition-transform motion-reduce:transition-none ${tableOpen ? 'rotate-90' : ''}`}
                  aria-hidden
                />
                {t('auto.components.stats.UsageDailyTokenChart.showTable', 'Show data table')}
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent animation="height">
              <div className="mt-2 overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/60 text-left text-muted-foreground">
                      <th className="px-2 py-1.5 font-medium">
                        {t('auto.components.stats.UsageDailyTokenChart.period', 'Period')}
                      </th>
                      {visibleSeries.map((item) => (
                        <th key={item.key} className="px-2 py-1.5 text-right font-medium">
                          {item.label}
                        </th>
                      ))}
                      <th className="px-2 py-1.5 text-right font-medium">
                        {t('auto.components.stats.UsageDailyTokenChart.total', 'Total')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {buckets.map((bucket) => (
                      <tr key={bucket.key} className="border-b border-border/40 last:border-b-0">
                        <td className="px-2 py-1.5 text-muted-foreground">
                          {formatBucketRange(bucket)}
                          {bucket.isIncomplete
                            ? ` (${t('auto.components.stats.UsageDailyTokenChart.partial', 'partial')})`
                            : ''}
                        </td>
                        {visibleSeries.map((item) => (
                          <td key={item.key} className="px-2 py-1.5 text-right tabular-nums">
                            {formatTokens(
                              bucket.entries.reduce(
                                (sum, entry) => sum + Math.max(0, item.value(entry)),
                                0
                              ),
                              intlLocale
                            )}
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-right font-mono text-muted-foreground tabular-nums">
                          {formatTokens(getVisibleTotal(bucket), intlLocale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CollapsibleContent>
          </Collapsible>
        </div>
      ) : null}
    </section>
  )
}
