import { useMemo, useState } from 'react'
import { ChartLine } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  USAGE_MULTI_METRIC_STYLE,
  formatUsageMultiMetricDay,
  formatUsageMultiMetricValue,
  usageMultiMetricLabel
} from './usage-multi-metric-format'
import { UsageMultiMetricChart } from './UsageMultiMetricChart'
import { UsageMultiMetricLegend } from './UsageMultiMetricLegend'
import { UsageMultiMetricTable } from './UsageMultiMetricTable'
import {
  buildUsageMultiMetricProjection,
  toggleUsageMultiMetric,
  USAGE_MULTI_METRIC_ORDER,
  type UsageMultiMetricDayInput,
  type UsageMultiMetricKey
} from './usage-multi-metric-model'

type UsageMultiMetricCompareCardProps = {
  days: readonly UsageMultiMetricDayInput[]
  className?: string
}

export function UsageMultiMetricCompareCard({
  days,
  className
}: UsageMultiMetricCompareCardProps): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const tokensUnit = t('components.stats.usageMultiMetric.tokensUnit', 'tokens')
  const [visible, setVisible] = useState<UsageMultiMetricKey[]>(USAGE_MULTI_METRIC_ORDER)
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null)
  const projection = useMemo(() => buildUsageMultiMetricProjection(days, visible), [days, visible])
  const shownSeries = projection.series.filter((series) =>
    projection.visibleKeys.includes(series.key)
  )
  const unavailable = projection.series.filter((series) => !series.available)
  const activePoint = focusedIndex === null ? null : (projection.points[focusedIndex] ?? null)
  const labelFor = (key: UsageMultiMetricKey): string => usageMultiMetricLabel(key, t)

  const focusIndex = (index: number): void => {
    if (projection.points.length === 0) {
      return
    }
    setFocusedIndex(Math.min(projection.points.length - 1, Math.max(0, index)))
  }

  const handleReadKey = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (projection.points.length === 0) {
      return
    }
    const current = focusedIndex ?? projection.points.length - 1
    const moves: Record<string, number> = {
      ArrowLeft: current - 1,
      ArrowRight: current + 1,
      Home: 0,
      End: projection.points.length - 1
    }
    if (!(event.key in moves)) {
      return
    }
    event.preventDefault()
    focusIndex(moves[event.key])
  }

  return (
    <section className={cn('rounded-lg border border-border bg-card/50 p-4', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-foreground">
            <ChartLine className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="break-words">
              {t('components.stats.usageMultiMetric.title', 'Daily metric comparison')}
            </span>
          </h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t(
              'components.stats.usageMultiMetric.description',
              'Each metric is scaled to its own range; focus the chart and use arrow keys to read a day.'
            )}
          </p>
        </div>
        <UsageMultiMetricLegend
          projection={projection}
          labelFor={labelFor}
          onToggle={(key) => setVisible((current) => toggleUsageMultiMetric(current, key))}
        />
      </div>

      {projection.isEmpty ? (
        <p className="mt-4 rounded-lg border border-dashed border-border/60 px-3 py-4 text-xs text-muted-foreground">
          {t('components.stats.usageMultiMetric.empty', 'No daily token activity in this range.')}
        </p>
      ) : (
        <>
          <UsageMultiMetricChart
            points={projection.points}
            series={projection.series}
            shownKeys={projection.visibleKeys}
            activeIndex={focusedIndex}
            onHoverIndex={setFocusedIndex}
            onReadKey={handleReadKey}
            ariaLabel={t(
              'components.stats.usageMultiMetric.chartAriaLabel',
              'Daily metric comparison. Use the left and right arrow keys to read each day.'
            )}
          />

          <p
            aria-live="polite"
            className="mt-1 flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/40 px-2.5 py-1.5 text-xs tabular-nums text-muted-foreground"
          >
            {activePoint ? (
              <>
                <span className="font-medium text-foreground">
                  {formatUsageMultiMetricDay(activePoint.day, intlLocale)}
                </span>
                {shownSeries.map((series) => (
                  <span key={series.key} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        USAGE_MULTI_METRIC_STYLE[series.key].dot
                      )}
                    />
                    {labelFor(series.key)}:{' '}
                    {formatUsageMultiMetricValue(
                      series.key,
                      activePoint.raw,
                      intlLocale,
                      tokensUnit
                    )}
                  </span>
                ))}
              </>
            ) : (
              <span>
                {t(
                  'components.stats.usageMultiMetric.focusHint',
                  'Hover or focus the chart to read every visible metric for a day.'
                )}
              </span>
            )}
          </p>

          <UsageMultiMetricTable projection={projection} labelFor={labelFor} />

          {unavailable.length > 0 ? (
            <p className="mt-2 text-2xs text-muted-foreground">
              {t(
                'components.stats.usageMultiMetric.unavailable',
                'Not plotted per day: {{metrics}}. The scanners report these totals for the whole scan range only.',
                { metrics: unavailable.map((series) => labelFor(series.key)).join(', ') }
              )}
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}
