import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatTokens } from './usage-formatters'
import type { UsageDailyTokenSeries } from './usage-daily-token-series'

type UsageDailyChartLegendProps<T> = {
  series: UsageDailyTokenSeries<T>[]
  seriesTotals: ReadonlyMap<string, number>
  hiddenKeys: ReadonlySet<string>
  visibleCount: number
  onToggle: (key: string) => void
  onIsolate: (key: string) => void
}

export function UsageDailyChartLegend<T>({
  series,
  seriesTotals,
  hiddenKeys,
  visibleCount,
  onToggle,
  onIsolate
}: UsageDailyChartLegendProps<T>): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  return (
    <TooltipProvider>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        {series.map((item) => {
          const isHidden = hiddenKeys.has(item.key)
          const subtotal = seriesTotals.get(item.key) ?? 0
          return (
            <Tooltip key={item.key}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  data-series-key={item.key}
                  aria-pressed={!isHidden}
                  // Keep at least one type shown so the chart never collapses to empty 0 bars.
                  disabled={!isHidden && visibleCount === 1}
                  onClick={(event) => {
                    if (event.shiftKey) {
                      onIsolate(item.key)
                      return
                    }
                    onToggle(item.key)
                  }}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-sm py-0.5 text-xs transition-opacity motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default',
                    isHidden
                      ? 'text-muted-foreground line-through opacity-35'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      'size-2 shrink-0 rounded-[2px]',
                      item.dotClassName ?? item.className
                    )}
                  />
                  <span>{item.label}</span>
                  <span className="font-mono text-2xs text-muted-foreground/80 tabular-nums">
                    {formatTokens(subtotal, intlLocale)}
                  </span>
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6}>
                {t(
                  'auto.components.stats.UsageDailyTokenChart.seriesHint',
                  'Click to toggle; Shift-click to show only {{label}}.',
                  { label: item.label }
                )}
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
    </TooltipProvider>
  )
}
