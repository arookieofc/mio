import { useId, useMemo, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible'
import { formatUsageTokens } from './usage-overview-model'
import type { UsageOverviewModel } from './usage-overview-types'
import {
  buildUsageChangeSummary,
  type UsageChangeProviderRow,
  type UsageChangeSummary,
  type UsageChangeWindowDays
} from './usage-change-summary-model'

const SPARK_WIDTH = 64
const SPARK_HEIGHT = 22

type ChangeDelta =
  | { kind: 'change'; value: number; percent: number | null; unit: 'tokens' | 'days' }
  | { kind: 'new' }
  | { kind: 'none' }

type ChangeRow = {
  id: string
  label: string
  current: string
  prior: string
  delta: ChangeDelta
  series?: { current: number[]; prior: number[] }
  notes: string[]
}

function signedNumber(value: number, format: (magnitude: number) => string): string {
  if (value === 0) {
    return format(0)
  }
  return `${value > 0 ? '+' : '\u2212'}${format(Math.abs(value))}`
}

function formatPercent(value: number, formatter: Intl.NumberFormat): string {
  return formatter.format(Math.abs(value) < 0.05 ? 0 : value / 100)
}

function sparkPath(series: number[], min: number, span: number): string {
  return series
    .map((value, index) => {
      const x = (index / Math.max(series.length - 1, 1)) * (SPARK_WIDTH - 6) + 3
      const y = SPARK_HEIGHT - 3 - ((value - min) / span) * (SPARK_HEIGHT - 6)
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

function UsageChangeSparkline({
  series
}: {
  series: { current: number[]; prior: number[] }
}): React.JSX.Element {
  const all = [...series.current, ...series.prior]
  const min = Math.min(0, ...all)
  const max = Math.max(1, ...all)
  const span = max - min || 1
  return (
    <svg
      width={SPARK_WIDTH}
      height={SPARK_HEIGHT}
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      className="hidden shrink-0 overflow-visible @sm:block"
      aria-hidden="true"
    >
      <path
        d={sparkPath(series.prior, min, span)}
        fill="none"
        strokeWidth={1}
        strokeDasharray="2 2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-muted-foreground"
      />
      <path
        d={sparkPath(series.current, min, span)}
        fill="none"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-foreground"
      />
    </svg>
  )
}

function DeltaValue({ delta }: { delta: ChangeDelta }): React.JSX.Element | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const percentFormatter = useMemo(
    () =>
      new Intl.NumberFormat(intlLocale, {
        style: 'percent',
        maximumFractionDigits: 1,
        signDisplay: 'exceptZero'
      }),
    [intlLocale]
  )

  if (delta.kind === 'none') {
    return null
  }
  if (delta.kind === 'new') {
    return (
      <span className="text-foreground">
        {t('components.stats.usageChangeSummary.newActivity', 'New activity')}
      </span>
    )
  }
  return (
    <>
      <span>
        {signedNumber(delta.value, (value) =>
          delta.unit === 'tokens'
            ? formatUsageTokens(value, intlLocale)
            : value.toLocaleString(intlLocale)
        )}
      </span>
      {delta.percent === null ? null : (
        <span className="ml-1.5 inline-flex items-center rounded-md bg-muted/60 px-1.5 py-0.5 text-2xs font-medium tabular-nums text-foreground">
          {formatPercent(delta.percent, percentFormatter)}
        </span>
      )}
    </>
  )
}

function ChangeSummaryRow({ row }: { row: ChangeRow }): React.JSX.Element {
  const t = useTranslate()
  const contentId = useId()
  const [open, setOpen] = useState(false)

  return (
    <Collapsible open={open} onOpenChange={setOpen} asChild>
      <div className="border-t border-border/40 px-0.5 first:border-t-0">
        <CollapsibleTrigger variant="row" aria-controls={contentId}>
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <ChevronRight
              className={cn(
                'size-3.5 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                open && 'rotate-90'
              )}
            />
            <span className="min-w-0 truncate text-xs font-medium text-foreground">
              {row.label}
            </span>
          </span>
          {row.series ? <UsageChangeSparkline series={row.series} /> : null}
          <span className="flex shrink-0 items-baseline gap-2 text-right">
            <span className="w-14 text-sm font-semibold tabular-nums text-foreground @sm:w-20">
              {row.current}
            </span>
            <span className="hidden w-20 text-2xs tabular-nums text-muted-foreground @sm:inline">
              {t('components.stats.usageChangeSummary.priorValue', 'was {{value}}', {
                value: row.prior
              })}
            </span>
            <span className="flex w-24 shrink-0 items-center justify-end gap-1 whitespace-nowrap text-2xs font-medium tabular-nums text-muted-foreground">
              <DeltaValue delta={row.delta} />
            </span>
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent id={contentId}>
          <ul className="space-y-1 pb-2.5 pl-5 text-2xs leading-relaxed text-muted-foreground">
            {row.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </CollapsibleContent>
      </div>
    </Collapsible>
  )
}

function PeriodTabs({
  value,
  onChange
}: {
  value: UsageChangeWindowDays
  onChange: (days: UsageChangeWindowDays) => void
}): React.JSX.Element {
  const t = useTranslate()
  const options: { days: UsageChangeWindowDays; label: string }[] = [
    { days: 7, label: t('components.stats.usageChangeSummary.period7d', '7d') },
    { days: 30, label: t('components.stats.usageChangeSummary.period30d', '30d') }
  ]
  return (
    <div
      role="tablist"
      aria-label={t('components.stats.usageChangeSummary.periodLabel', 'Comparison period')}
      className="inline-flex shrink-0 items-center rounded-lg border border-border/50 bg-muted/70 p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.days}
          type="button"
          role="tab"
          aria-selected={value === option.days}
          onClick={() => onChange(option.days)}
          className={cn(
            'rounded-md px-2.5 py-1 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            value === option.days
              ? 'bg-background font-medium text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function rangeNotes(summary: UsageChangeSummary, t: Translate): string[] {
  return [
    t('components.stats.usageChangeSummary.currentRange', 'Current: {{start}} to {{end}}', {
      start: summary.current.startDay,
      end: summary.current.endDay
    }),
    t('components.stats.usageChangeSummary.priorRange', 'Previous: {{start}} to {{end}}', {
      start: summary.prior.startDay,
      end: summary.prior.endDay
    })
  ]
}

function totalNotes(summary: UsageChangeSummary, t: Translate): string[] {
  const notes = rangeNotes(summary, t)
  if (summary.includesInProgressToday) {
    notes.push(
      t(
        'components.stats.usageChangeSummary.includesToday',
        'Today is still counting, so the current window can end with a partial day.'
      )
    )
  }
  if (summary.totalHasNewActivity) {
    notes.push(
      t(
        'components.stats.usageChangeSummary.zeroBaseline',
        'The previous window had no tokens, so there is no percentage baseline.'
      )
    )
  }
  return notes
}

function providerNotes(
  summary: UsageChangeSummary,
  provider: UsageChangeProviderRow,
  t: Translate
): string[] {
  const notes = rangeNotes(summary, t)
  if (provider.hasNewActivity) {
    notes.push(
      t(
        'components.stats.usageChangeSummary.providerNewActivity',
        'This provider had no tokens in the previous window.'
      )
    )
  }
  if (summary.coverage.scanning.includes(provider.id)) {
    notes.push(
      t(
        'components.stats.usageChangeSummary.providerScanning',
        'A scan is still running, so this row may be incomplete.'
      )
    )
  }
  if (provider.scanError) {
    notes.push(
      t('components.stats.usageChangeSummary.providerFailed', 'Last scan failed: {{error}}', {
        error: provider.scanError
      })
    )
  } else if (!provider.comparable) {
    notes.push(
      t(
        'components.stats.usageChangeSummary.providerNoScan',
        'No scanned usage for this provider yet, so the change is not comparable.'
      )
    )
  }
  if (summary.coverage.partialPricing.includes(provider.id)) {
    notes.push(
      t(
        'components.stats.usageChangeSummary.providerPartialPricing',
        'Some model prices are missing; token counts are unaffected.'
      )
    )
  }
  return notes
}

function changeDelta(value: number, prior: number, unit: 'tokens' | 'days'): ChangeDelta {
  if (prior === 0) {
    return value > 0 ? { kind: 'new' } : { kind: 'none' }
  }
  return {
    kind: 'change',
    value: value - prior,
    // Why: a day-count delta already reads exactly; a percentage on top only repeats it.
    percent: unit === 'days' ? null : ((value - prior) / prior) * 100,
    unit
  }
}

function buildRows(summary: UsageChangeSummary, t: Translate, intlLocale: string): ChangeRow[] {
  const tokens = (value: number): string => formatUsageTokens(value, intlLocale)
  return [
    {
      id: 'total',
      label: t('components.stats.usageChangeSummary.totalTokens', 'Total tokens'),
      current: tokens(summary.current.totalTokens),
      prior: tokens(summary.prior.totalTokens),
      delta: summary.totalHasNewActivity
        ? { kind: 'new' }
        : {
            kind: 'change',
            value: summary.totalDeltaTokens,
            percent: summary.totalDeltaPercent,
            unit: 'tokens'
          },
      series: { current: summary.current.series, prior: summary.prior.series },
      notes: totalNotes(summary, t)
    },
    {
      id: 'active-days',
      label: t('components.stats.usageChangeSummary.activeDays', 'Active days'),
      current: summary.current.activeDays.toLocaleString(intlLocale),
      prior: summary.prior.activeDays.toLocaleString(intlLocale),
      delta: changeDelta(summary.current.activeDays, summary.prior.activeDays, 'days'),
      notes: rangeNotes(summary, t)
    },
    ...summary.providerRows.map((provider) => ({
      id: provider.id,
      label: provider.label,
      current: tokens(provider.currentTokens),
      prior: tokens(provider.priorTokens),
      delta: provider.hasNewActivity
        ? ({ kind: 'new' } as const)
        : {
            kind: 'change' as const,
            value: provider.deltaTokens,
            percent: provider.deltaPercent,
            unit: 'tokens' as const
          },
      series: provider.series,
      notes: providerNotes(summary, provider, t)
    }))
  ]
}

export function UsageChangeSummarySection({
  overview
}: {
  overview: UsageOverviewModel
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [windowDays, setWindowDays] = useState<UsageChangeWindowDays>(7)
  const summary = useMemo(
    () => buildUsageChangeSummary(overview.daily, overview, windowDays),
    [overview, windowDays]
  )
  const rows = useMemo(() => buildRows(summary, t, intlLocale), [summary, t, intlLocale])

  return (
    <section className="@container mt-4 rounded-lg border border-border/60 bg-card/30 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-foreground">
            {t('components.stats.usageChangeSummary.title', 'What changed')}
          </h4>
          <p className="mt-1 text-xs text-muted-foreground">
            {t(
              'components.stats.usageChangeSummary.subtitle',
              'Current {{days}} days compared with the {{days}} days before',
              { days: windowDays }
            )}
          </p>
        </div>
        <PeriodTabs value={windowDays} onChange={setWindowDays} />
      </div>

      {summary.current.totalTokens === 0 && summary.prior.totalTokens === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border/60 px-3 py-4 text-xs text-muted-foreground">
          {t(
            'components.stats.usageChangeSummary.empty',
            'No token activity in either window yet.'
          )}
        </p>
      ) : (
        <div className="mt-3">
          {rows.map((row) => (
            <ChangeSummaryRow key={row.id} row={row} />
          ))}
        </div>
      )}
    </section>
  )
}
