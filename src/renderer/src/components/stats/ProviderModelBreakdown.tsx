import { useMemo, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { ProviderIcon } from '../status-bar/usage/provider-usage-panel'
import { formatCost, formatTokens } from './usage-formatters'
import { projectUsageBreakdown } from './usage-breakdown-projection'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { UsageProviderId, UsageProviderModelRow } from './usage-overview-types'

type ModelMetric = 'tokens' | 'cost'

const SEGMENT_TONES = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5']

/** Per-model split for one provider, drawn from the provider's already-scanned summary. */
export function ProviderModelBreakdown({
  providerId,
  providerLabel,
  models
}: {
  providerId: UsageProviderId
  providerLabel: string
  models: readonly UsageProviderModelRow[]
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [metric, setMetric] = useState<ModelMetric>('tokens')
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const unpricedCount = models.filter((model) => model.estimatedCostUsd === null).length
  const allUnpriced = models.every((model) => model.estimatedCostUsd === null)
  const activeMetric: ModelMetric = allUnpriced ? 'tokens' : metric
  const rows = models.map((model) => ({
    key: model.key,
    label: model.label,
    value: activeMetric === 'cost' ? (model.estimatedCostUsd ?? 0) : model.tokens
  }))
  const projection = useMemo(() => projectUsageBreakdown(rows, 5), [rows])
  const segments = projection.rows.map((row, index) => ({
    key: row.key,
    share: row.share,
    className: SEGMENT_TONES[Math.min(index, SEGMENT_TONES.length - 1)]
  }))
  if (projection.other) {
    segments.push({
      key: 'other',
      share: projection.other.share,
      className: 'bg-muted-foreground/35'
    })
  }
  const formatValue = (value: number): string =>
    activeMetric === 'cost' ? formatCost(value) : formatTokens(value, intlLocale)

  return (
    <div className="mt-3 space-y-3 border-t border-border/60 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ProviderIcon provider={providerId} />
          {t(
            'auto.components.stats.ProviderModelBreakdown.title',
            'Model split for the current scan range'
          )}
        </span>
        <SegmentedControl
          value={activeMetric}
          disabled={allUnpriced}
          ariaLabel={t(
            'auto.components.stats.ProviderModelBreakdown.metricAriaLabel',
            'Model breakdown metric'
          )}
          onValueChange={setMetric}
          options={[
            {
              value: 'tokens',
              label: t('auto.components.stats.ProviderModelBreakdown.tokens', 'Tokens')
            },
            {
              value: 'cost',
              label: t('auto.components.stats.ProviderModelBreakdown.cost', 'Est. cost')
            }
          ]}
        />
      </div>

      {projection.isEmpty ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'auto.components.stats.ProviderModelBreakdown.empty',
            'This provider has not reported a per-model split for the current range.'
          )}
        </p>
      ) : (
        <>
          <div
            className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted/70 p-0.5"
            role="img"
            aria-label={t(
              'auto.components.stats.ProviderModelBreakdown.barAriaLabel',
              'Per-model share of {{metric}} for {{provider}}',
              {
                metric:
                  activeMetric === 'cost'
                    ? t('auto.components.stats.ProviderModelBreakdown.cost', 'Est. cost')
                    : t('auto.components.stats.ProviderModelBreakdown.tokens', 'Tokens'),
                provider: providerLabel
              }
            )}
          >
            {segments.map((segment) => (
              <div
                key={segment.key}
                className={`${segment.className} rounded-full transition-opacity motion-reduce:transition-none ${
                  activeKey !== null && segment.key !== activeKey ? 'opacity-35' : 'opacity-100'
                }`}
                style={{ width: `${segment.share * 100}%` }}
                onMouseEnter={() => setActiveKey(segment.key)}
                onMouseLeave={() => setActiveKey(null)}
              />
            ))}
          </div>

          <ul className="space-y-0.5">
            {projection.rows.map((row, index) => {
              const model = models.find((candidate) => candidate.key === row.key)
              return (
                <li
                  key={row.key}
                  className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors hover:bg-accent/50 motion-reduce:transition-none"
                  onMouseEnter={() => setActiveKey(row.key)}
                  onMouseLeave={() => setActiveKey(null)}
                >
                  <span
                    className={`size-2 shrink-0 rounded-[2px] ${SEGMENT_TONES[Math.min(index, SEGMENT_TONES.length - 1)]}`}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate text-foreground">{row.label}</span>
                  {model?.hasInferredPricing ? (
                    <Badge variant="referenceLabel" className="shrink-0">
                      {t('auto.components.stats.ProviderModelBreakdown.inferredPrice', 'inferred')}
                    </Badge>
                  ) : null}
                  <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                    {formatValue(row.value)}
                  </span>
                  <span className="w-9 shrink-0 text-right text-muted-foreground tabular-nums">
                    {Math.round(row.share * 100)}%
                  </span>
                </li>
              )
            })}
            {projection.other ? (
              <li
                className="-mx-2 flex items-center gap-2 rounded-md px-2 py-1 text-xs transition-colors hover:bg-accent/50 motion-reduce:transition-none"
                onMouseEnter={() => setActiveKey('other')}
                onMouseLeave={() => setActiveKey(null)}
              >
                <span
                  className="size-2 shrink-0 rounded-[2px] bg-muted-foreground/35"
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {t(
                    'auto.components.stats.ProviderModelBreakdown.otherModels',
                    'Other models ({{count}})',
                    { count: projection.other.count }
                  )}
                </span>
                <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                  {formatValue(projection.other.value)}
                </span>
                <span className="w-9 shrink-0 text-right text-muted-foreground tabular-nums">
                  {Math.round(projection.other.share * 100)}%
                </span>
              </li>
            ) : null}
          </ul>

          {activeMetric === 'cost' && unpricedCount > 0 ? (
            <p className="text-2xs text-muted-foreground">
              {t(
                'auto.components.stats.ProviderModelBreakdown.unpricedCaveat',
                '{{count}} model(s) have no price, so cost shares cover priced tokens only.',
                { count: unpricedCount }
              )}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
