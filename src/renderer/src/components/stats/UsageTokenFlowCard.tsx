import { useId, useMemo, useState } from 'react'
import { ChevronRight, HelpCircle } from 'lucide-react'
import { Collapsible, CollapsibleContent } from '../ui/collapsible'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { SegmentedControl } from '@/components/ui/segmented-control'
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
  const [tableOpen, setTableOpen] = useState(false)
  const description = t(
    'components.stats.usageTokenFlow.description',
    'Provider → model → token category for the scanned range.'
  )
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
    <section
      className={cn('@container rounded-lg border border-border/60 bg-card/40 p-4', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h4 className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
              {t('components.stats.usageTokenFlow.title', 'Token flow')}
            </h4>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label={description}
                    className="inline-flex size-4 shrink-0 cursor-help items-center justify-center rounded-full text-muted-foreground/80 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  >
                    <HelpCircle className="size-3" aria-hidden />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" sideOffset={4}>
                  {description}
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
          {!flow.isEmpty ? (
            <div className="mt-1 font-mono text-2xl font-semibold tracking-tight text-foreground tabular-nums">
              {formatValue(flow.totalValue)}
            </div>
          ) : null}
        </div>
        <SegmentedControl
          value={activeMetric}
          ariaLabel={t('components.stats.usageTokenFlow.metricAriaLabel', 'Flow metric')}
          onValueChange={setMetric}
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

          <div className="mt-3 hidden items-center justify-between gap-3 border-t border-border/50 pt-2.5 text-2xs tabular-nums text-muted-foreground @2xl:flex">
            <div aria-live="polite" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              {activeLink ? (
                <>
                  <span className="break-words font-medium text-foreground">
                    {endpointLabel(activeLink.source)} → {endpointLabel(activeLink.target)}
                  </span>
                  <span className="font-mono">{formatValue(activeLink.value)}</span>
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
                  <span className="font-mono">{formatValue(activeNode.value)}</span>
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
            <button
              type="button"
              aria-expanded={tableOpen}
              onClick={() => setTableOpen((open) => !open)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-2xs text-muted-foreground transition-colors hover:bg-accent/50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <ChevronRight
                aria-hidden
                className={cn(
                  'size-3 transition-transform motion-reduce:transition-none',
                  tableOpen && 'rotate-90'
                )}
              />
              {t('components.stats.usageTokenFlow.showTable', 'Show details')}
            </button>
          </div>

          <Collapsible open={tableOpen} onOpenChange={setTableOpen} className="hidden @2xl:block">
            <CollapsibleContent animation="height">
              <UsageTokenFlowTable
                flow={flow}
                metric={activeMetric}
                formatValue={formatValue}
                onFocus={setFocusedId}
              />
            </CollapsibleContent>
          </Collapsible>

          <div className="@2xl:hidden">
            <UsageTokenFlowTable
              flow={flow}
              metric={activeMetric}
              formatValue={formatValue}
              onFocus={setFocusedId}
            />
          </div>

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
