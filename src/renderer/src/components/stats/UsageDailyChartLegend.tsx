import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'
import { Toggle } from '../ui/toggle'
import { useTranslate } from '@/i18n/use-translate'
import type { UsageDailyTokenSeries } from './usage-daily-token-series'

type UsageDailyChartLegendProps<T> = {
  series: UsageDailyTokenSeries<T>[]
  hiddenKeys: ReadonlySet<string>
  visibleCount: number
  onToggle: (key: string) => void
  onIsolate: (key: string) => void
}

export function UsageDailyChartLegend<T>({
  series,
  hiddenKeys,
  visibleCount,
  onToggle,
  onIsolate
}: UsageDailyChartLegendProps<T>): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-wrap gap-1.5">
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
                  disabled={!isHidden && visibleCount === 1}
                  onClick={(event) => {
                    if (event.shiftKey) {
                      onIsolate(item.key)
                      return
                    }
                    onToggle(item.key)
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
  )
}
