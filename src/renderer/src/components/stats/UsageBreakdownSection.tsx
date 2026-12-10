import { useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible'
import { translate } from '@/i18n/i18n'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { formatCost, formatTokens } from './usage-formatters'
import { projectUsageBreakdown } from './usage-breakdown-projection'

export type UsageBreakdownRow = {
  key: string
  label: string
  tokens: number
  sessions: number
  eventsOrTurns: number
  hasInferredPricing?: boolean
  estimatedCostUsd?: number | null
}

type UsageBreakdownSectionProps = {
  title: string
  topLabel: string
  topValue: string | null | undefined
  rows: UsageBreakdownRow[]
  eventsOrTurns: 'events' | 'turns'
}

const SEGMENT_TONES = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4', 'bg-chart-5']

function sessionCountLabel(count: number, t: Translate = translate): string {
  return t('stats.usageBreakdown.sessions', '{{count}} sessions', {
    count,
    defaultValue_one: '{{count}} session'
  })
}

function activityCountLabel(
  count: number,
  unit: 'events' | 'turns',
  t: Translate = translate
): string {
  if (unit === 'turns') {
    return t('stats.usageBreakdown.turns', '{{count}} turns', {
      count,
      defaultValue_one: '{{count}} turn'
    })
  }
  return t('stats.usageBreakdown.events', '{{count}} events', {
    count,
    defaultValue_one: '{{count}} event'
  })
}

function usageRowCounts(row: UsageBreakdownRow, unit: 'events' | 'turns', t?: Translate): string {
  return `${sessionCountLabel(row.sessions, t)} • ${activityCountLabel(row.eventsOrTurns, unit, t)}`
}

export function UsageBreakdownSection({
  title,
  topLabel,
  topValue,
  rows,
  eventsOrTurns
}: UsageBreakdownSectionProps): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [otherOpen, setOtherOpen] = useState(false)
  const projection = useMemo(
    () =>
      projectUsageBreakdown(
        rows.map((row) => ({ key: row.key, label: row.label, value: row.tokens })),
        5
      ),
    [rows]
  )
  const rowByKey = useMemo(() => new Map(rows.map((row) => [row.key, row])), [rows])
  const segments = projection.rows.map((row, index) => ({
    key: row.key,
    share: row.share,
    className: SEGMENT_TONES[Math.min(index, SEGMENT_TONES.length - 1)]
  }))
  if (projection.other) {
    segments.push({
      key: '__other',
      share: projection.other.share,
      className: 'bg-muted-foreground/35'
    })
  }

  const renderRow = (
    row: UsageBreakdownRow,
    share: number,
    toneIndex: number
  ): React.JSX.Element => {
    const isActive = activeKey === row.key
    return (
      <div
        key={row.key}
        data-active={isActive ? 'true' : undefined}
        className="-mx-2 space-y-1 rounded-md px-2 py-1 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
        tabIndex={0}
        onMouseEnter={() => setActiveKey(row.key)}
        onMouseLeave={() => setActiveKey(null)}
        onFocus={() => setActiveKey(row.key)}
        onBlur={() => setActiveKey(null)}
      >
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={`size-2 shrink-0 rounded-[2px] ${SEGMENT_TONES[Math.min(toneIndex, SEGMENT_TONES.length - 1)]}`}
              aria-hidden
            />
            <span className="min-w-0 truncate text-foreground">{row.label}</span>
          </span>
          <span className="flex shrink-0 items-baseline gap-2 font-mono text-muted-foreground tabular-nums">
            {formatTokens(row.tokens, intlLocale)}
            <span className="w-9 text-right text-2xs">{Math.round(share * 100)}%</span>
          </span>
        </div>
        <div className="pl-4 text-xs text-muted-foreground">
          {usageRowCounts(row, eventsOrTurns, t)}
          {row.hasInferredPricing
            ? ` ${t('auto.components.stats.UsageBreakdownSection.247c93ca92', '• inferred pricing')}`
            : ''}
          {row.estimatedCostUsd !== null && row.estimatedCostUsd !== undefined
            ? ` • ${formatCost(row.estimatedCostUsd)}`
            : ''}
        </div>
      </div>
    )
  }

  return (
    <section className="rounded-lg border border-border/60 bg-card/40 p-4">
      <div className="mb-3">
        <h4 className="text-sm font-semibold text-foreground">{title}</h4>
        <p className="text-xs text-muted-foreground">
          {topLabel}{' '}
          {topValue ?? t('auto.components.stats.UsageBreakdownSection.7765a4c3e1', 'n/a')}
        </p>
      </div>
      {projection.isEmpty ? (
        <p className="text-xs text-muted-foreground">
          {t(
            'auto.components.stats.UsageBreakdownSection.empty',
            'No token usage recorded for this range.'
          )}
        </p>
      ) : (
        <>
          <div
            className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted/70 p-0.5"
            role="img"
            aria-label={t(
              'auto.components.stats.UsageBreakdownSection.barAriaLabel',
              'Share of total tokens by {{title}}',
              { title }
            )}
          >
            {segments.map((segment) => (
              <div
                key={segment.key}
                className={`${segment.className} rounded-full transition-opacity motion-reduce:transition-none ${
                  activeKey !== null && segment.key !== activeKey ? 'opacity-30' : 'opacity-100'
                }`}
                style={{ width: `${segment.share * 100}%` }}
                onMouseEnter={() => setActiveKey(segment.key)}
                onMouseLeave={() => setActiveKey(null)}
              />
            ))}
          </div>

          <div className="mt-3 space-y-0.5">
            {projection.rows.map((row, index) => {
              const source = rowByKey.get(row.key)
              return source ? renderRow(source, row.share, index) : null
            })}
          </div>

          {projection.other ? (
            <Collapsible open={otherOpen} onOpenChange={setOtherOpen} className="mt-1">
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="-mx-2 flex w-full items-center gap-2 rounded-md px-2 py-1 text-xs text-muted-foreground outline-none transition-colors hover:bg-accent/50 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                  aria-expanded={otherOpen}
                >
                  <ChevronRight
                    className={`size-3.5 transition-transform motion-reduce:transition-none ${otherOpen ? 'rotate-90' : ''}`}
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1 truncate text-left">
                    {t('auto.components.stats.UsageBreakdownSection.other', 'Other ({{count}})', {
                      count: projection.other.count
                    })}
                  </span>
                  <span className="font-mono tabular-nums">
                    {formatTokens(projection.other.value, intlLocale)}
                  </span>
                  <span className="w-9 text-right text-2xs tabular-nums">
                    {Math.round(projection.other.share * 100)}%
                  </span>
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent animation="height">
                <div className="ml-2 space-y-0.5 border-l border-border/50 pl-2">
                  {projection.other.rows.map((row, index) => {
                    const source = rowByKey.get(row.key)
                    return source ? renderRow(source, row.share, index + 2) : null
                  })}
                </div>
              </CollapsibleContent>
            </Collapsible>
          ) : null}
        </>
      )}
    </section>
  )
}
