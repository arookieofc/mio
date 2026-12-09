import { cn } from '@/lib/class-names'
import { USAGE_MULTI_METRIC_STYLE } from './usage-multi-metric-format'
import {
  USAGE_MULTI_METRIC_ORDER,
  type UsageMultiMetricKey,
  type UsageMultiMetricProjection
} from './usage-multi-metric-model'

type UsageMultiMetricLegendProps = {
  projection: UsageMultiMetricProjection
  labelFor: (key: UsageMultiMetricKey) => string
  onToggle: (key: UsageMultiMetricKey) => void
}

/** Pressed chips double as the visible-series legend, so a chip never desyncs from the canvas. */
export function UsageMultiMetricLegend({
  projection,
  labelFor,
  onToggle
}: UsageMultiMetricLegendProps): React.JSX.Element {
  return (
    <div className="flex flex-wrap gap-1.5">
      {USAGE_MULTI_METRIC_ORDER.map((key) => {
        const series = projection.series.find((item) => item.key === key)
        const active = projection.visibleKeys.includes(key)
        const style = USAGE_MULTI_METRIC_STYLE[key]
        return (
          <button
            key={key}
            type="button"
            aria-pressed={active}
            disabled={!series?.available}
            onClick={() => onToggle(key)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'border-border/80 bg-card text-foreground shadow-xs'
                : 'border-border/50 bg-transparent text-muted-foreground hover:bg-accent/50 hover:text-foreground',
              !series?.available && 'pointer-events-none opacity-50'
            )}
          >
            <svg width="14" height="8" viewBox="0 0 14 8" aria-hidden>
              <line
                x1="0"
                y1="4"
                x2="14"
                y2="4"
                strokeLinecap="round"
                strokeWidth={style.width}
                strokeDasharray={style.dash}
                className={style.stroke}
              />
            </svg>
            {labelFor(key)}
          </button>
        )
      })}
    </div>
  )
}
