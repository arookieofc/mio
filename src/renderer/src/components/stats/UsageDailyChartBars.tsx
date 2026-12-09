import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'
import { formatTokens } from './usage-formatters'
import { formatBucketAxisLabel, formatBucketRange } from './usage-daily-bucket-labels'
import type { UsageChartBucket } from './usage-daily-chart-projection'
import type { UsageDailyPriorBucket } from './usage-daily-prior-period'
import type { UsageDailyTokenSeries } from './usage-daily-token-series'

type UsageDailyChartBarsProps<T extends { day: string }> = {
  buckets: UsageChartBucket<T>[]
  visibleSeries: UsageDailyTokenSeries<T>[]
  seriesIndex: Map<string, number>
  firstSeriesAt: 'bottom' | 'top'
  tokensLabel: string
  maxScale: number
  comparePrior: boolean
  priorByKey: Map<string, UsageDailyPriorBucket>
  priorTotals: Map<string, number>
  partialLabel: string
}

function segmentValue<T>(series: UsageDailyTokenSeries<T>, bucket: UsageChartBucket<T>): number {
  return bucket.entries.reduce((sum, entry) => sum + Math.max(0, series.value(entry)), 0)
}

function segmentTooltipValue<T>(
  series: UsageDailyTokenSeries<T>,
  bucket: UsageChartBucket<T>
): number {
  return bucket.entries.reduce(
    (sum, entry) => sum + (series.tooltipValue?.(entry) ?? series.value(entry)),
    0
  )
}

export function UsageDailyChartBars<T extends { day: string }>({
  buckets,
  visibleSeries,
  seriesIndex,
  firstSeriesAt,
  tokensLabel,
  maxScale,
  comparePrior,
  priorByKey,
  priorTotals,
  partialLabel
}: UsageDailyChartBarsProps<T>): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const percentFormatter = new Intl.NumberFormat(intlLocale, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero'
  })
  const formatDelta = (current: number, prior: number): string => {
    if (prior <= 0) {
      return current > 0 ? t('components.stats.usageDailyChart.newActivity', 'new') : '—'
    }
    return percentFormatter.format((current - prior) / prior)
  }

  return (
    <div>
      <div className="grid grid-flow-col auto-cols-fr gap-3">
        {buckets.map((bucket) => (
          <span
            key={bucket.key}
            className="truncate text-center text-2xs text-muted-foreground tabular-nums"
            title={formatBucketRange(bucket)}
          >
            {formatTokens(
              visibleSeries.reduce((sum, item) => sum + segmentValue(item, bucket), 0),
              intlLocale
            )}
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
          {buckets.map((bucket) => {
            const prior = comparePrior ? priorByKey.get(bucket.key) : undefined
            const priorTotal = comparePrior ? (priorTotals.get(bucket.key) ?? null) : null
            return (
              <div key={bucket.key} className="relative flex h-full min-w-0 justify-center">
                {priorTotal !== null && priorTotal > 0 ? (
                  <div
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-0 z-10"
                    style={{ bottom: `${(priorTotal / maxScale) * 100}%` }}
                  >
                    <span className="absolute inset-x-0 -bottom-px border-t border-dashed border-muted-foreground/70" />
                    <span className="absolute -bottom-[3px] left-1/2 size-1.5 -translate-x-1/2 rounded-full border border-muted-foreground/80 bg-card" />
                  </div>
                ) : null}
                <div className="flex h-full w-full max-w-14 items-end overflow-hidden rounded-t-md">
                  <div
                    className={`flex h-full w-full ${firstSeriesAt === 'bottom' ? 'flex-col-reverse' : 'flex-col justify-end'}`}
                  >
                    {visibleSeries.map((item) => {
                      const value = segmentValue(item, bucket)
                      const tooltipValue = segmentTooltipValue(item, bucket)
                      const priorIndex = seriesIndex.get(item.key) ?? -1
                      const priorSeriesValue =
                        prior && priorIndex >= 0 ? (prior.tooltipValues[priorIndex] ?? 0) : null
                      return value > 0 ? (
                        <TooltipProvider key={item.key}>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <div
                                className={`${item.className} opacity-85 transition-opacity hover:opacity-100 motion-reduce:transition-none`}
                                style={{ height: `${(value / maxScale) * 100}%` }}
                              />
                            </TooltipTrigger>
                            <TooltipContent side="top" sideOffset={8}>
                              <div className="text-xs">
                                <div>{formatBucketRange(bucket)}</div>
                                <div className="tabular-nums">
                                  {item.label}: {tooltipValue.toLocaleString(intlLocale)}{' '}
                                  {tokensLabel}
                                </div>
                                {priorSeriesValue !== null ? (
                                  <div className="text-muted-foreground tabular-nums">
                                    {t(
                                      'components.stats.usageDailyChart.priorSeries',
                                      'Prior: {{value}} {{unit}}',
                                      {
                                        value: priorSeriesValue.toLocaleString(intlLocale),
                                        unit: tokensLabel
                                      }
                                    )}
                                    {prior ? (
                                      <span className="ml-1">
                                        ({formatDelta(tooltipValue, priorSeriesValue)})
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                              </div>
                            </TooltipContent>
                          </Tooltip>
                        </TooltipProvider>
                      ) : null
                    })}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="mt-1.5 grid grid-flow-col auto-cols-fr gap-3">
        {buckets.map((bucket) => (
          <span key={bucket.key} className="truncate text-center text-2xs text-muted-foreground">
            {formatBucketAxisLabel(bucket)}
          </span>
        ))}
      </div>
      <div className="grid grid-flow-col auto-cols-fr gap-3">
        {buckets.map((bucket) => {
          const priorTotal = comparePrior ? priorTotals.get(bucket.key) : undefined
          const currentTotal = visibleSeries.reduce(
            (sum, item) => sum + segmentValue(item, bucket),
            0
          )
          return (
            <span
              key={bucket.key}
              className="truncate text-center text-3xs text-muted-foreground tabular-nums"
            >
              {bucket.isIncomplete ? partialLabel : null}
              {priorTotal !== undefined ? (
                <span className="ml-0.5">{formatDelta(currentTotal, priorTotal)}</span>
              ) : null}
            </span>
          )
        })}
      </div>
    </div>
  )
}
