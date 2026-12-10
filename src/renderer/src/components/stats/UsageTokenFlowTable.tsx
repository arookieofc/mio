import { useTranslate } from '@/i18n/use-translate'
import { tokenFlowNodeLabel } from './usage-token-flow-labels'
import type { UsageTokenFlowMetric, UsageTokenFlowProjection } from './usage-token-flow-model'

export function UsageTokenFlowTable({
  flow,
  metric,
  formatValue,
  onFocus
}: {
  flow: UsageTokenFlowProjection
  metric: UsageTokenFlowMetric
  formatValue: (value: number) => string
  onFocus: (id: string | null) => void
}): React.JSX.Element {
  const t = useTranslate()
  const rows = flow.columns[0].flatMap((provider) =>
    flow.links
      .filter(
        (link) =>
          link.source === provider.id &&
          (flow.nodes.find((node) => node.id === link.target)?.kind ?? '') !== 'category'
      )
      .map((link) => ({ provider, link }))
  )

  return (
    <table className="mt-3 w-full text-xs">
      <caption className="sr-only">
        {t('components.stats.usageTokenFlow.tableCaption', 'Token flow values as a table')}
      </caption>
      <thead>
        <tr className="border-b border-border/50 text-left text-muted-foreground">
          <th className="py-1 font-medium">
            {t('components.stats.usageTokenFlow.columnProviders', 'Providers')}
          </th>
          <th className="py-1 font-medium">
            {t('components.stats.usageTokenFlow.columnModels', 'Models')}
          </th>
          <th className="py-1 text-right font-medium">
            {metric === 'cost'
              ? t('components.stats.usageTokenFlow.metricCost', 'Est. cost')
              : t('components.stats.usageTokenFlow.metricTokens', 'Tokens')}
          </th>
          <th className="py-1 text-right font-medium">
            {t('components.stats.usageTokenFlow.tableShare', 'Share')}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ provider, link }) => {
          const target = flow.nodes.find((node) => node.id === link.target)
          return (
            <tr
              key={link.id}
              tabIndex={0}
              className="border-b border-border/40 last:border-b-0 focus-visible:bg-accent/50 focus-visible:outline-none"
              onMouseEnter={() => onFocus(link.id)}
              onMouseLeave={() => onFocus(null)}
              onFocus={() => onFocus(link.id)}
              onBlur={() => onFocus(null)}
            >
              <td className="py-1 text-muted-foreground">{provider.label}</td>
              <td className="py-1 text-foreground">
                {target ? tokenFlowNodeLabel(target, t) : ''}
              </td>
              <td className="py-1 text-right tabular-nums">{formatValue(link.value)}</td>
              <td className="py-1 text-right tabular-nums text-muted-foreground">
                {Math.round(link.share * 100)}%
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
