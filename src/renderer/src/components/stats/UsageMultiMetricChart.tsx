import { useId } from 'react'
import { cn } from '@/lib/class-names'
import {
  USAGE_MULTI_METRIC_CHART_HEIGHT,
  USAGE_MULTI_METRIC_CHART_WIDTH,
  USAGE_MULTI_METRIC_PAD_LEFT,
  USAGE_MULTI_METRIC_PAD_TOP,
  USAGE_MULTI_METRIC_PAD_RIGHT,
  USAGE_MULTI_METRIC_VIEW_HEIGHT,
  USAGE_MULTI_METRIC_VIEW_WIDTH,
  buildUsageMultiMetricAreaSegments,
  buildUsageMultiMetricSegments,
  usageMultiMetricPointX,
  usageMultiMetricPointY
} from './usage-multi-metric-geometry'
import { USAGE_MULTI_METRIC_STYLE } from './usage-multi-metric-format'
import type {
  UsageMultiMetricKey,
  UsageMultiMetricPoint,
  UsageMultiMetricSeries
} from './usage-multi-metric-model'

type UsageMultiMetricChartProps = {
  points: readonly UsageMultiMetricPoint[]
  series: UsageMultiMetricSeries[]
  shownKeys: readonly UsageMultiMetricKey[]
  activeIndex: number | null
  onHoverIndex: (index: number | null) => void
  onReadKey: (event: React.KeyboardEvent<HTMLDivElement>) => void
  ariaLabel: string
}

const LABEL_EVERY = 8

export function UsageMultiMetricChart({
  points,
  series,
  shownKeys,
  activeIndex,
  onHoverIndex,
  onReadKey,
  ariaLabel
}: UsageMultiMetricChartProps): React.JSX.Element {
  const areaGradientId = `${useId().replace(/:/g, '')}-area`
  const count = points.length
  const activePoint = activeIndex === null ? null : (points[activeIndex] ?? null)
  const shown = series.filter((item) => shownKeys.includes(item.key))
  const primarySeries = shown[0] ?? null
  const labelStep = Math.max(1, Math.ceil(count / LABEL_EVERY))

  const handlePointerMove = (event: React.MouseEvent<SVGSVGElement>): void => {
    if (count === 0) {
      return
    }
    const rect = event.currentTarget.getBoundingClientRect()
    const scale = USAGE_MULTI_METRIC_VIEW_WIDTH / Math.max(rect.width, 1)
    const x = (event.clientX - rect.left) * scale
    const ratio = (x - USAGE_MULTI_METRIC_PAD_LEFT) / Math.max(USAGE_MULTI_METRIC_CHART_WIDTH, 1)
    onHoverIndex(Math.round(ratio * Math.max(count - 1, 0)))
  }

  return (
    <div
      role="group"
      tabIndex={0}
      aria-label={ariaLabel}
      className="mt-3 overflow-x-auto rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onKeyDown={onReadKey}
      onBlur={() => onHoverIndex(null)}
    >
      <svg
        viewBox={`0 0 ${USAGE_MULTI_METRIC_VIEW_WIDTH} ${USAGE_MULTI_METRIC_VIEW_HEIGHT}`}
        className="block h-auto w-full min-w-[400px] select-none"
        aria-hidden
        onMouseMove={handlePointerMove}
        onMouseLeave={() => onHoverIndex(null)}
      >
        {primarySeries ? (
          <defs>
            <linearGradient id={areaGradientId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={USAGE_MULTI_METRIC_STYLE[primarySeries.key].colorVar}
                stopOpacity={0.16}
              />
              <stop
                offset="100%"
                stopColor={USAGE_MULTI_METRIC_STYLE[primarySeries.key].colorVar}
                stopOpacity={0}
              />
            </linearGradient>
          </defs>
        ) : null}
        {[0, 0.5, 1].map((fraction) => {
          const y = usageMultiMetricPointY(fraction)
          return (
            <line
              key={fraction}
              x1={USAGE_MULTI_METRIC_PAD_LEFT}
              x2={USAGE_MULTI_METRIC_VIEW_WIDTH - USAGE_MULTI_METRIC_PAD_RIGHT}
              y1={y}
              y2={y}
              className="stroke-border/45"
              strokeDasharray={fraction === 0 ? undefined : '2 4'}
            />
          )
        })}
        {primarySeries
          ? buildUsageMultiMetricAreaSegments(primarySeries.points).map((areaPath, index) => (
              <path
                key={`area-${primarySeries.key}-${index}`}
                d={areaPath}
                fill={`url(#${areaGradientId})`}
              />
            ))
          : null}
        {points.map((point, index) =>
          index % labelStep === 0 || index === count - 1 ? (
            <text
              key={point.day}
              x={usageMultiMetricPointX(index, count)}
              y={USAGE_MULTI_METRIC_VIEW_HEIGHT - 6}
              textAnchor={index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'}
              className="fill-muted-foreground text-[8.5px] tabular-nums"
            >
              {point.day.slice(5)}
            </text>
          ) : null
        )}
        {shown.map((item) => {
          const style = USAGE_MULTI_METRIC_STYLE[item.key]
          const present = item.points.filter((value) => value !== null).length
          return (
            <g key={item.key}>
              {buildUsageMultiMetricSegments(item.points).map((path, index) => (
                <path
                  key={`${item.key}-${index}`}
                  d={path}
                  fill="none"
                  strokeWidth={style.width}
                  strokeDasharray={style.dash}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={style.stroke}
                />
              ))}
              {present === 1
                ? item.points.map((value, index) =>
                    value === null ? null : (
                      <circle
                        key={`single-${item.key}-${index}`}
                        cx={usageMultiMetricPointX(index, count)}
                        cy={usageMultiMetricPointY(value)}
                        r={2.2}
                        className={cn(style.stroke, 'fill-card')}
                        strokeWidth={1.75}
                      />
                    )
                  )
                : null}
            </g>
          )
        })}
        {activePoint ? (
          <line
            x1={usageMultiMetricPointX(activePoint.index, count)}
            x2={usageMultiMetricPointX(activePoint.index, count)}
            y1={USAGE_MULTI_METRIC_PAD_TOP}
            y2={USAGE_MULTI_METRIC_PAD_TOP + USAGE_MULTI_METRIC_CHART_HEIGHT}
            className="stroke-border"
            strokeDasharray="2 2"
          />
        ) : null}
        {shown.map((item) => {
          const dotY = activePoint ? item.points[activePoint.index] : null
          return activePoint && dotY !== null && dotY !== undefined ? (
            <circle
              key={`dot-${item.key}`}
              cx={usageMultiMetricPointX(activePoint.index, count)}
              cy={usageMultiMetricPointY(dotY)}
              r={2.6}
              className={cn(USAGE_MULTI_METRIC_STYLE[item.key].stroke, 'fill-card')}
              strokeWidth={2}
            />
          ) : null
        })}
      </svg>
    </div>
  )
}
