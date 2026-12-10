import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieUsageGroup,
  MagpieUsageSummary
} from '../../../../../shared/magpie/magpie-types'
import { Button } from '../../ui/button'
import { formatMagpieCompactTokens, formatMagpieCost } from './magpie-usage-format'

type BreakdownKind = 'models' | 'agents' | 'accounts'

const BREAKDOWN_ORDER: readonly BreakdownKind[] = ['models', 'agents', 'accounts']

function sortUsageGroups(rows: MagpieUsageGroup[]): MagpieUsageGroup[] {
  return [...rows].sort((a, b) => {
    if (b.cost !== a.cost) {
      return b.cost - a.cost
    }
    return b.calls - a.calls
  })
}

type MagpieUsageBreakdownProps = {
  usage: MagpieUsageSummary
}

export function MagpieUsageBreakdown({ usage }: MagpieUsageBreakdownProps): React.JSX.Element {
  const t = useTranslate()
  const [kind, setKind] = useState<BreakdownKind>('models')

  const labels: Record<BreakdownKind, string> = {
    models: t('settings.magpie.usage.breakdown.byModel', 'By Model'),
    agents: t('settings.magpie.usage.breakdown.byAgent', 'By Agent'),
    accounts: t('settings.magpie.usage.breakdown.byAccount', 'By Account')
  }

  const rows = useMemo(() => sortUsageGroups(usage[kind] ?? []), [usage, kind])
  const totalTokens = (row: MagpieUsageGroup): number =>
    row.input + row.output + row.cacheRead + row.cacheWrite + row.reasoning

  return (
    <div className="space-y-2 pt-3">
      <div className="flex flex-wrap gap-1">
        {BREAKDOWN_ORDER.map((option) => (
          <Button
            key={option}
            size="xs"
            variant={kind === option ? 'secondary' : 'ghost'}
            onClick={() => setKind(option)}
          >
            {labels[option]}
          </Button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('settings.magpie.usage.breakdown.empty', 'No breakdown rows for this period.')}
        </p>
      ) : (
        <div className="max-h-64 divide-y divide-border/50 overflow-y-auto scrollbar-sleek pr-1">
          {rows.map((row) => (
            <div
              key={`${kind}:${row.id}`}
              className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-xs"
            >
              <div className="min-w-0">
                <div className="truncate font-mono text-[11px] font-medium">{row.id}</div>
                {row.provider ? (
                  <div className="truncate text-[10px] text-muted-foreground">{row.provider}</div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums text-muted-foreground">
                <span>
                  {t('settings.magpie.usage.breakdown.calls', '{{count}} calls', {
                    count: row.calls
                  })}
                </span>
                {row.errors > 0 ? (
                  <span className="text-destructive">
                    {t('settings.magpie.usage.breakdown.errors', '{{count}} err', {
                      count: row.errors
                    })}
                  </span>
                ) : null}
                <span>{formatMagpieCompactTokens(totalTokens(row))}</span>
                <span className="font-medium text-foreground">{formatMagpieCost(row.cost)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
