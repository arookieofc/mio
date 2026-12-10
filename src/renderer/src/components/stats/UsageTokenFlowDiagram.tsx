import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  tokenFlowNodeColor,
  tokenFlowNodeLabel,
  tokenFlowNodeTone
} from './usage-token-flow-labels'
import {
  USAGE_TOKEN_FLOW_VIEW_WIDTH,
  type UsageTokenFlowLink,
  type UsageTokenFlowProjection
} from './usage-token-flow-model'
import { COLUMN_X } from './usage-token-flow-types'

function linkIsActive(link: UsageTokenFlowLink, focus: ReadonlySet<string> | null): boolean {
  return focus === null || focus.has(link.source) || focus.has(link.target)
}

export function UsageTokenFlowDiagram({
  flow,
  gradientPrefix,
  focus,
  formatValue,
  onFocus,
  ariaLabel
}: {
  flow: UsageTokenFlowProjection
  gradientPrefix: string
  focus: ReadonlySet<string> | null
  formatValue: (value: number) => string
  onFocus: (id: string | null) => void
  ariaLabel: string
}): React.JSX.Element {
  const t = useTranslate()
  const showCategories = flow.metric !== 'cost'
  // Why: a cost flow stops at models; they take the far column, so the headers follow them.
  const headers = [
    {
      id: 'providers',
      x: COLUMN_X[0] - 8,
      anchor: 'end' as const,
      label: t('components.stats.usageTokenFlow.columnProviders', 'Providers')
    },
    {
      id: 'models',
      x: COLUMN_X[showCategories ? 1 : 2] + 14,
      anchor: 'start' as const,
      label: t('components.stats.usageTokenFlow.columnModels', 'Models')
    },
    ...(showCategories
      ? [
          {
            id: 'categories',
            x: COLUMN_X[2] + 14,
            anchor: 'start' as const,
            label: t('components.stats.usageTokenFlow.columnCategories', 'Categories')
          }
        ]
      : [])
  ] as const

  return (
    <div className="mt-3 hidden overflow-x-auto @2xl:block">
      <svg
        role="img"
        aria-label={ariaLabel}
        viewBox={`0 0 ${USAGE_TOKEN_FLOW_VIEW_WIDTH} ${flow.height}`}
        className="block h-auto w-full min-w-[560px] select-none"
      >
        <defs>
          {flow.links.map((link) => {
            const source = flow.nodes.find((node) => node.id === link.source)
            const target = flow.nodes.find((node) => node.id === link.target)
            return (
              <linearGradient
                key={link.id}
                id={`${gradientPrefix}-${link.id}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor={tokenFlowNodeColor(source)} stopOpacity={0.38} />
                <stop offset="100%" stopColor={tokenFlowNodeColor(target)} stopOpacity={0.38} />
              </linearGradient>
            )
          })}
        </defs>
        {headers.map(({ id, x, anchor, label }) => (
          <text
            key={id}
            x={x}
            y={12}
            textAnchor={anchor}
            className="fill-muted-foreground text-[9px] font-semibold tracking-wider uppercase"
          >
            {label}
          </text>
        ))}
        {flow.links.map((link) => (
          <path
            key={link.id}
            d={link.path}
            fill={`url(#${gradientPrefix}-${link.id})`}
            className={cn(
              'transition-opacity motion-reduce:transition-none',
              focus === null
                ? 'opacity-60'
                : linkIsActive(link, focus)
                  ? 'opacity-100'
                  : 'opacity-15'
            )}
            onMouseEnter={() => onFocus(link.id)}
            onMouseLeave={() => onFocus(null)}
          />
        ))}
        {flow.nodes.map((node) => {
          const active = focus === null || focus.has(node.id)
          const label = tokenFlowNodeLabel(node, t)
          const leftLabel = node.column === 0
          const textX = leftLabel ? node.x - 8 : node.x + node.width + 8
          const textAnchor = leftLabel ? 'end' : 'start'
          const shortLabel = label.length > 20 ? `${label.slice(0, 19)}…` : label
          const stacked = node.height >= 24
          const centerY = node.y + node.height / 2
          const valueText = formatValue(node.value)
          return (
            <g
              key={node.id}
              className={cn(
                'cursor-pointer transition-opacity motion-reduce:transition-none',
                active ? 'opacity-100' : 'opacity-25'
              )}
              onMouseEnter={() => onFocus(node.id)}
              onMouseLeave={() => onFocus(null)}
            >
              <rect
                x={node.x}
                y={node.y}
                width={node.width}
                height={node.height}
                rx={3}
                className={tokenFlowNodeTone(node)}
              />
              {stacked ? (
                <>
                  <text
                    x={textX}
                    y={centerY - 2}
                    textAnchor={textAnchor}
                    paintOrder="stroke"
                    strokeWidth={2.5}
                    className="fill-foreground stroke-card text-[10px] font-medium"
                  >
                    {shortLabel}
                  </text>
                  <text
                    x={textX}
                    y={centerY + 10}
                    textAnchor={textAnchor}
                    paintOrder="stroke"
                    strokeWidth={2.5}
                    className="fill-muted-foreground stroke-card font-mono text-[9px] tabular-nums"
                  >
                    {valueText}
                  </text>
                </>
              ) : (
                <text
                  x={textX}
                  y={centerY + 3.5}
                  textAnchor={textAnchor}
                  paintOrder="stroke"
                  strokeWidth={2.5}
                  className="fill-foreground stroke-card text-[9.5px] font-medium tabular-nums"
                >
                  {shortLabel} · {valueText}
                </text>
              )}
            </g>
          )
        })}
      </svg>
    </div>
  )
}
