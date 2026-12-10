import { useMemo, useState, type JSX } from 'react'
import { ChevronDown, Coins } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import type { AutomationRunUsage } from '../../../../../shared/automations/history/automation-run'
import { formatAutomationCost, formatAutomationTokens } from './automation-usage-model'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  buildAutomationRunCostModel,
  type AutomationRunCostCategory
} from './automation-run-cost-model'

function categoryLabel(t: Translate, category: AutomationRunCostCategory): string {
  switch (category) {
    case 'input':
      return t('automations.runCost.category.input', 'Input')
    case 'output':
      return t('automations.runCost.category.output', 'Output')
    case 'cacheRead':
      return t('automations.runCost.category.cacheRead', 'Cache read')
    case 'cacheWrite':
      return t('automations.runCost.category.cacheWrite', 'Cache write')
    case 'reasoning':
      return t('automations.runCost.category.reasoning', 'Reasoning')
    case 'other':
      return t('automations.runCost.category.other', 'Unattributed')
  }
}

const CATEGORY_BAR_TONE: Record<AutomationRunCostCategory, string> = {
  input: 'bg-chart-1',
  cacheRead: 'bg-chart-2',
  output: 'bg-chart-3',
  cacheWrite: 'bg-chart-4/75',
  reasoning: 'bg-chart-4',
  other: 'bg-muted-foreground/45'
}

/** Contribution bars share one scale so the largest row fills the track. */
function CostBar({ share, tone }: { share: number; tone: string }): JSX.Element {
  return (
    <span aria-hidden="true" className="block h-2 w-full overflow-hidden rounded-full bg-muted">
      <span
        className={cn('block h-full rounded-full', tone)}
        style={{ width: `${Math.max(2, Math.round(share * 100))}%` }}
      />
    </span>
  )
}

export function AutomationRunCostBreakdown({
  usage,
  className
}: {
  usage: AutomationRunUsage | null | undefined
  className?: string
}): JSX.Element | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const model = useMemo(() => buildAutomationRunCostModel(usage), [usage])
  const [mode, setMode] = useState<'tokens' | 'cost'>('tokens')
  if (model.unavailableMessage || model.rows.length === 0) {
    return null
  }
  const costMode = model.totalCostUsd !== null && mode === 'cost'
  const maxShare = model.rows.reduce((max, row) => Math.max(max, row.share), 0) || 1
  return (
    <section
      className={cn(
        '@container overflow-hidden rounded-lg border border-border/70 bg-card text-card-foreground shadow-xs',
        className
      )}
      data-automation-run-cost=""
    >
      <Collapsible defaultOpen>
        <CollapsibleTrigger variant="row">
          <span className="flex w-full min-w-0 items-center gap-2 px-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
              <Coins aria-hidden="true" className="size-3.5" />
            </span>
            <span className="truncate">
              {t('automations.runCost.title', 'Usage & cost contribution')}
            </span>
            <span className="ms-auto hidden items-center gap-2 text-xs font-normal text-muted-foreground tabular-nums @sm:flex">
              {model.totalCostUsd !== null && (
                <span className="shrink-0">{formatAutomationCost(model.totalCostUsd, t)}</span>
              )}
              {model.totalTokens !== null && (
                <span className="shrink-0">
                  {t('automations.runCost.totalTokens', '{{tokens}} tokens', {
                    count: model.totalTokens,
                    tokens: formatAutomationTokens(model.totalTokens, intlLocale),
                    defaultValue_one: '{{tokens}} token'
                  })}
                </span>
              )}
              <ChevronDown
                aria-hidden="true"
                className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
              />
            </span>
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="border-t border-border/60 px-3 pb-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
              <p className="hidden min-w-0 flex-1 text-xs text-muted-foreground @sm:block">
                {costMode
                  ? t(
                      'automations.runCost.costHint',
                      'Cost is the run total, split across categories by token share.'
                    )
                  : t(
                      'automations.runCost.tokensHint',
                      'Token categories add up to this run’s total; child runs are counted where they ran.'
                    )}
              </p>
              {model.totalCostUsd !== null && (
                <SegmentedControl
                  ariaLabel={t('automations.runCost.modeLabel', 'Breakdown by')}
                  value={costMode ? 'cost' : 'tokens'}
                  onValueChange={setMode}
                  size="xs"
                  options={[
                    { value: 'tokens', label: t('automations.runCost.modeTokens', 'Tokens') },
                    { value: 'cost', label: t('automations.runCost.modeCost', 'Cost') }
                  ]}
                />
              )}
            </div>
            <ul className="grid gap-2">
              {model.rows.map((row) => {
                const tone = CATEGORY_BAR_TONE[row.key]
                return (
                  <li
                    key={row.key}
                    className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-2.5"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        aria-hidden="true"
                        className={cn('size-2 shrink-0 rounded-full', tone)}
                      />
                      <span className="truncate">{categoryLabel(t, row.key)}</span>
                    </span>
                    <CostBar share={row.share / maxShare} tone={tone} />
                    <span className="min-w-24 text-end text-xs tabular-nums">
                      {costMode
                        ? formatAutomationCost(row.costUsd, t)
                        : formatAutomationTokens(row.tokens, intlLocale)}
                      <span className="ms-1.5 text-muted-foreground">
                        {Math.round(row.share * 100)}%
                      </span>
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}
