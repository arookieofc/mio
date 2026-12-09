import { useId, useMemo, useState } from 'react'
import { GitBranch } from 'lucide-react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { StatsSegmentedSwitch } from './StatsSegmentedSwitch'
import { UsageTokenFlowDiagram } from './UsageTokenFlowDiagram'
import { UsageTokenFlowTable } from './UsageTokenFlowTable'
import { formatTokenFlowMetric, tokenFlowNodeLabel } from './usage-token-flow-labels'
import {
  buildUsageTokenFlow,
  getUsageTokenFlowAvailability,
  type UsageTokenFlowMetric,
  type UsageTokenFlowProjection
} from './usage-token-flow-model'
import type { UsageProviderOverview } from './usage-overview-types'

type UsageTokenFlowCardProps = {
  providers: readonly UsageProviderOverview[]
  className?: string
}

function buildPathFocus(flow: UsageTokenFlowProjection, nodeId: string): Set<string> {
  const ids = new Set([nodeId])
  for (const link of flow.links) {
    if (link.source === nodeId || link.target === nodeId) {
      ids.add(link.source)
      ids.add(link.target)
    }
  }
  return ids
}

function shareLabel(value: number): string {
  return `${Math.round(value * 100)}%`
}

export function UsageTokenFlowCard({
  providers,
  className
}: UsageTokenFlowCardProps): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const gradientPrefix = useId().replace(/:/g, '')
  const tokensLabel = t('components.stats.usageTokenFlow.tokensUnit', 'tokens')
  const [metric, setMetric] = useState<UsageTokenFlowMetric>('tokens')
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const availability = useMemo(() => getUsageTokenFlowAvailability(providers), [providers])
  // Why: an unpriced selection would silently blank the diagram, so it falls back to tokens.
  const activeMetric: UsageTokenFlowMetric =
    metric === 'cost' && !availability.hasCost ? 'tokens' : metric
  const flow = useMemo(
    () => buildUsageTokenFlow(providers, activeMetric),
    [providers, activeMetric]
  )
  const focus = useMemo(
    () => (focusedId ? buildPathFocus(flow, focusedId) : null),
    [flow, focusedId]
  )
  const activeLink =
    focusedId === null ? null : (flow.links.find((link) => link.id === focusedId) ?? null)
  const activeNode =
    focusedId === null ? null : (flow.nodes.find((node) => node.id === focusedId) ?? null)
  const formatValue = (value: number): string =>
    formatTokenFlowMetric(value, activeMetric, intlLocale, tokensLabel)
  const endpointLabel = (id: string): string => {
    const node = flow.nodes.find((candidate) => candidate.id === id)
    return node ? tokenFlowNodeLabel(node, t) : id
  }

  return (
    <section className={cn('@container rounded-lg border border-border bg-card/50 p-4', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="flex min-w-0 items-center gap-1.5 text-sm font-semibold text-foreground">
            <GitBranch className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="break-words">
              {t('components.stats.usageTokenFlow.title', 'Token flow')}
            </span>
          </h4>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t(
              'components.stats.usageTokenFlow.description',
              'Provider → model → token category for the scanned range.'
            )}
          </p>
        </div>
        <StatsSegmentedSwitch
          value={activeMetric}
          ariaLabel={t('components.stats.usageTokenFlow.metricAriaLabel', 'Flow metric')}
          onChange={setMetric}
          options={[
            {
              value: 'tokens',
              label: t('components.stats.usageTokenFlow.metricTokens', 'Tokens'),
              disabled: !availability.hasTokens
            },
            {
              value: 'cost',
              label: t('components.stats.usageTokenFlow.metricCost', 'Est. cost'),
              disabled: !availability.hasCost
            }
          ]}
        />
      </div>

      {flow.isEmpty ? (
        <p className="mt-4 rounded-lg border border-dashed border-border/60 px-3 py-4 text-xs text-muted-foreground">
          {activeMetric === 'cost'
            ? t(
                'components.stats.usageTokenFlow.emptyCost',
                'No priced tokens in this range, so there is no cost flow to draw.'
              )
            : t('components.stats.usageTokenFlow.empty', 'No token activity in this range yet.')}
        </p>
      ) : (
        <>
          <UsageTokenFlowDiagram
            flow={flow}
            gradientPrefix={gradientPrefix}
            focus={focus}
            formatValue={formatValue}
            onFocus={setFocusedId}
            ariaLabel={t(
              'components.stats.usageTokenFlow.diagramAriaLabel',
              'Sankey diagram of {{metric}} by provider, model, and token category',
              {
                metric:
                  activeMetric === 'cost'
                    ? t('components.stats.usageTokenFlow.metricCost', 'Est. cost')
                    : t('components.stats.usageTokenFlow.metricTokens', 'Tokens')
              }
            )}
          />

          <p className="mt-3 text-xs text-muted-foreground @2xl:hidden">
            {t(
              'components.stats.usageTokenFlow.narrowFallback',
              'The diagram needs more width; the table below lists the same flow.'
            )}
          </p>

          <div
            className={cn(
              'mt-2 min-h-8 flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-muted/40 px-2.5 py-1.5 text-xs tabular-nums text-muted-foreground',
              // Why: below @2xl the diagram is hidden, so the idle hover hint would point at nothing.
              activeLink || activeNode ? 'flex' : 'hidden @2xl:flex'
            )}
            aria-live="polite"
          >
            {activeLink ? (
              <>
                <span className="break-words font-medium text-foreground">
                  {endpointLabel(activeLink.source)} → {endpointLabel(activeLink.target)}
                </span>
                <span>{formatValue(activeLink.value)}</span>
                <span>
                  {t('components.stats.usageTokenFlow.shareOfTotal', '{{percent}} of total', {
                    percent: shareLabel(activeLink.share)
                  })}
                </span>
              </>
            ) : activeNode ? (
              <>
                <span className="break-words font-medium text-foreground">
                  {tokenFlowNodeLabel(activeNode, t)}
                </span>
                <span>{formatValue(activeNode.value)}</span>
                <span>
                  {t('components.stats.usageTokenFlow.shareOfTotal', '{{percent}} of total', {
                    percent: shareLabel(activeNode.share)
                  })}
                </span>
              </>
            ) : (
              <span>
                {t(
                  'components.stats.usageTokenFlow.focusHint',
                  'Hover or focus a node to isolate its path.'
                )}
              </span>
            )}
          </div>

          <UsageTokenFlowTable
            flow={flow}
            metric={activeMetric}
            formatValue={formatValue}
            onFocus={setFocusedId}
          />

          {activeMetric === 'cost' && availability.unpricedProviderCount > 0 ? (
            <p className="mt-2 text-2xs text-muted-foreground">
              {t(
                'components.stats.usageTokenFlow.unpricedCaveat',
                '{{count}} provider(s) report tokens but no price; their cost is omitted, not estimated.',
                { count: availability.unpricedProviderCount }
              )}
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}
