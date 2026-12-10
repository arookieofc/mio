import { usageFailureMessage } from './usage-failure-message'
import { useUsageObservation } from '../../store/slices/usage/use-usage-observation'
import { useMemo, useState } from 'react'
import { CalendarDays, Coins, DatabaseZap, RefreshCw, Sparkles } from 'lucide-react'
import { useAppStore } from '../../store'
import { Button } from '../ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import { StatCard } from './StatCard'
import { UsageDateRangePicker } from './UsageDateRangePicker'
import {
  ALL_USAGE_DATES,
  buildUsageWindow,
  clampUsageDateRange,
  getUsageDateBounds
} from './usage-date-range-model'
import { buildUsageOverview, formatUsageCost, formatUsageTokens } from './usage-overview-model'
import { DailyIntensityGrid, TokenMixBar } from './usage-overview-sections'
import { UsageChangeSummarySection } from './UsageChangeSummarySection'
import { UsageOverviewProvidersSection } from './UsageOverviewProvidersSection'
import { UsageTokenBudgetSection } from './UsageTokenBudgetSection'
import { UsageTokenFlowCard } from './UsageTokenFlowCard'
import { UsageMultiMetricCompareCard } from './UsageMultiMetricCompareCard'
import { buildUsageMultiMetricDays } from './usage-multi-metric-days'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUpdatedAt } from './usage-formatters'

function formatPercent(value: number | null): string {
  if (value === null) {
    return 'n/a'
  }
  return `${Math.round(value * 100)}%`
}

export function UsageOverviewPane(): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const claudeFailure = useAppStore((state) => state.claudeUsageFailure)
  const claudeScanState = useAppStore((state) => state.claudeUsageScanState)
  const claudeSummary = useAppStore((state) => state.claudeUsageSummary)
  const claudeDaily = useAppStore((state) => state.claudeUsageDaily)
  const claudeModelBreakdown = useAppStore((state) => state.claudeUsageModelBreakdown)
  const codexFailure = useAppStore((state) => state.codexUsageFailure)
  const codexScanState = useAppStore((state) => state.codexUsageScanState)
  const codexSummary = useAppStore((state) => state.codexUsageSummary)
  const codexDaily = useAppStore((state) => state.codexUsageDaily)
  const codexModelBreakdown = useAppStore((state) => state.codexUsageModelBreakdown)
  const openCodeFailure = useAppStore((state) => state.openCodeUsageFailure)
  const openCodeScanState = useAppStore((state) => state.openCodeUsageScanState)
  const openCodeSummary = useAppStore((state) => state.openCodeUsageSummary)
  const openCodeDaily = useAppStore((state) => state.openCodeUsageDaily)
  const openCodeModelBreakdown = useAppStore((state) => state.openCodeUsageModelBreakdown)
  const museFailure = useAppStore((state) => state.museUsageFailure)
  const museScanState = useAppStore((state) => state.museUsageScanState)
  const museSummary = useAppStore((state) => state.museUsageSummary)
  const museDaily = useAppStore((state) => state.museUsageDaily)
  const museModelBreakdown = useAppStore((state) => state.museUsageModelBreakdown)
  const observeClaudeUsage = useAppStore((state) => state.observeClaudeUsage)
  const observeCodexUsage = useAppStore((state) => state.observeCodexUsage)
  const observeOpenCodeUsage = useAppStore((state) => state.observeOpenCodeUsage)
  const observeMuseUsage = useAppStore((state) => state.observeMuseUsage)
  const refreshClaudeUsage = useAppStore((state) => state.refreshClaudeUsage)
  const refreshCodexUsage = useAppStore((state) => state.refreshCodexUsage)
  const refreshOpenCodeUsage = useAppStore((state) => state.refreshOpenCodeUsage)
  const refreshMuseUsage = useAppStore((state) => state.refreshMuseUsage)
  const enableClaudeUsage = useAppStore((state) => state.enableClaudeUsage)
  const enableCodexUsage = useAppStore((state) => state.enableCodexUsage)
  const enableOpenCodeUsage = useAppStore((state) => state.enableOpenCodeUsage)
  const enableMuseUsage = useAppStore((state) => state.enableMuseUsage)
  const recordFeatureInteraction = useAppStore((state) => state.recordFeatureInteraction)

  useUsageObservation(observeClaudeUsage)
  useUsageObservation(observeCodexUsage)
  useUsageObservation(observeOpenCodeUsage)
  useUsageObservation(observeMuseUsage)

  const input = useMemo(
    () => ({
      claude: {
        scanState: claudeScanState,
        summary: claudeSummary,
        daily: claudeDaily,
        modelBreakdown: claudeModelBreakdown
      },
      codex: {
        scanState: codexScanState,
        summary: codexSummary,
        daily: codexDaily,
        modelBreakdown: codexModelBreakdown
      },
      opencode: {
        scanState: openCodeScanState,
        summary: openCodeSummary,
        daily: openCodeDaily,
        modelBreakdown: openCodeModelBreakdown
      },
      muse: {
        scanState: museScanState,
        summary: museSummary,
        daily: museDaily,
        modelBreakdown: museModelBreakdown
      }
    }),
    [
      claudeDaily,
      claudeModelBreakdown,
      claudeScanState,
      claudeSummary,
      codexDaily,
      codexModelBreakdown,
      codexScanState,
      codexSummary,
      museDaily,
      museModelBreakdown,
      museScanState,
      museSummary,
      openCodeDaily,
      openCodeModelBreakdown,
      openCodeScanState,
      openCodeSummary
    ]
  )
  const fullOverview = useMemo(() => buildUsageOverview(input, t), [input, t])
  // StatsHostScope keys the pane's parent to the selected host.
  const [rangeChoice, setRangeChoice] = useState(ALL_USAGE_DATES)
  const [today] = useState(() => new Date())
  const bounds = getUsageDateBounds(fullOverview.daily, today)
  const range = clampUsageDateRange(rangeChoice, bounds)
  const { startDay, endDay } = range
  const { overview, heatmapDays, windowNote } = useMemo(
    () => buildUsageWindow(fullOverview, input, { startDay, endDay }, today),
    [fullOverview, input, startDay, endDay, today]
  )
  const multiMetricDays = useMemo(
    () => buildUsageMultiMetricDays(input, { startDay, endDay }),
    [input, startDay, endDay]
  ).days
  const budgetDays = useMemo(
    () => overview.daily.map((entry) => ({ day: entry.day, tokens: entry.totalTokens })),
    [overview.daily]
  )
  const isScanning = overview.providers.some((provider) => provider.isScanning)

  const failures = [
    { name: 'Claude', message: usageFailureMessage(claudeFailure, t) },
    { name: 'Codex', message: usageFailureMessage(codexFailure, t) },
    { name: 'OpenCode', message: usageFailureMessage(openCodeFailure, t) },
    { name: 'Muse', message: usageFailureMessage(museFailure, t) }
  ]
  const failureGroups = new Map<string, string[]>()
  for (const { name, message } of failures) {
    if (message) {
      failureGroups.set(message, [...(failureGroups.get(message) ?? []), name])
    }
  }
  const knownProviders = {
    claude: claudeScanState,
    codex: codexScanState,
    opencode: openCodeScanState,
    muse: museScanState
  }
  const allProvidersKnown = Object.values(knownProviders).every(Boolean)
  const canRefresh =
    overview.hasAnyEnabledProvider ||
    failureGroups.size > 0 ||
    Object.values(knownProviders).some((state) => !state)

  const handleRefresh = (): void => {
    void Promise.all([
      claudeScanState?.enabled || claudeFailure || !claudeScanState
        ? refreshClaudeUsage()
        : Promise.resolve(),
      codexScanState?.enabled || codexFailure || !codexScanState
        ? refreshCodexUsage()
        : Promise.resolve(),
      openCodeScanState?.enabled || openCodeFailure || !openCodeScanState
        ? refreshOpenCodeUsage()
        : Promise.resolve(),
      museScanState?.enabled || museFailure || !museScanState
        ? refreshMuseUsage()
        : Promise.resolve()
    ])
  }

  return (
    <div className="space-y-4" data-testid="usage-overview-pane">
      <section className="@container">
        <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-start @2xl:justify-between">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">
              {t('auto.components.stats.UsageOverviewPane.c760c481c5', 'Usage Overview')}
            </h3>
            <p className="mt-1 text-xs tabular-nums text-muted-foreground">
              {formatUpdatedAt(overview.lastUpdatedAt, t, intlLocale)}
              {overview.hasPartialCost
                ? t(
                    'auto.components.stats.UsageOverviewPane.55c910f4f1',
                    '- some model prices are unavailable'
                  )
                : ''}
            </p>
            {[...failureGroups].map(([message, names]) => (
              <p key={message} role="alert" className="mt-1 text-xs text-destructive">
                {names.join(', ')}: {message}
              </p>
            ))}
          </div>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {overview.hasAnyEnabledProvider ? (
              <UsageDateRangePicker
                range={range}
                bounds={bounds}
                today={today}
                onChange={setRangeChoice}
              />
            ) : null}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={handleRefresh}
                  disabled={!canRefresh || isScanning}
                  aria-label={t(
                    'auto.components.stats.UsageOverviewPane.e06d1baf5c',
                    'Refresh usage overview'
                  )}
                >
                  <RefreshCw
                    className={`size-3.5 ${isScanning ? 'motion-safe:animate-spin' : ''}`}
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                {t('auto.components.stats.UsageOverviewPane.ca6bc5fded', 'Refresh')}
              </TooltipContent>
            </Tooltip>
          </div>
        </div>

        {allProvidersKnown && !overview.hasAnyEnabledProvider ? (
          <div className="mt-4 rounded-lg border border-dashed border-border/60 bg-card/30 px-4 py-5">
            <div className="max-w-xl space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-foreground">
                  {t('auto.components.stats.UsageOverviewPane.49405ccc8d', 'Start tracking tokens')}
                </h4>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(
                    'auto.components.stats.UsageOverviewPane.6c00c46815',
                    'Enable a provider to scan local agent logs and build the combined token ledger.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    recordFeatureInteraction('usage-tracking')
                    void enableClaudeUsage()
                  }}
                  disabled={!claudeScanState}
                >
                  {t('auto.components.stats.UsageOverviewPane.0ea0cae435', 'Enable Claude')}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    recordFeatureInteraction('usage-tracking')
                    void enableCodexUsage()
                  }}
                  disabled={!codexScanState}
                >
                  {t('auto.components.stats.UsageOverviewPane.2f1ee2878b', 'Enable Codex')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    recordFeatureInteraction('usage-tracking')
                    void enableOpenCodeUsage()
                  }}
                  disabled={!openCodeScanState}
                >
                  {t('auto.components.stats.UsageOverviewPane.2d13e57f72', 'Enable OpenCode')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    recordFeatureInteraction('usage-tracking')
                    void enableMuseUsage()
                  }}
                  disabled={!museScanState}
                >
                  {t('auto.components.stats.UsageOverviewPane.enableMuse', 'Enable Muse')}
                </Button>
              </div>
            </div>
          </div>
        ) : overview.hasAnyEnabledProvider ? (
          <>
            <div className="mt-4 grid gap-3 @md:grid-cols-2 @4xl:grid-cols-4">
              <StatCard
                label={t('auto.components.stats.UsageOverviewPane.3887b94ce5', 'Total tokens')}
                value={formatUsageTokens(overview.totalTokens, intlLocale)}
                icon={<Sparkles className="size-4" />}
              />
              <StatCard
                label={
                  windowNote?.fullScanCost
                    ? t('stats.usageDates.fullScanCost', 'Est. cost (full scan)')
                    : t('auto.components.stats.UsageOverviewPane.0eaf937335', 'Est. cost')
                }
                value={formatUsageCost(overview.estimatedCostUsd)}
                icon={<Coins className="size-4" />}
              />
              <StatCard
                label={t('auto.components.stats.UsageOverviewPane.327603fe8b', 'Active days')}
                value={overview.activeDays.toLocaleString(intlLocale)}
                icon={<CalendarDays className="size-4" />}
              />
              <StatCard
                label={t('auto.components.stats.UsageOverviewPane.70f36452d4', 'Cache share')}
                value={formatPercent(overview.cacheShare)}
                icon={<DatabaseZap className="size-4" />}
              />
            </div>

            <UsageChangeSummarySection overview={fullOverview} />

            {range.startDay || overview.hasAnyData ? (
              <div className="mt-4 grid gap-4 @4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
                <DailyIntensityGrid
                  days={heatmapDays}
                  bestDay={overview.bestDay}
                  isWindowed={Boolean(range.startDay)}
                />
                <TokenMixBar overview={overview} />
              </div>
            ) : allProvidersKnown ? (
              <div className="mt-4 rounded-lg border border-dashed border-border/60 bg-card/30 px-4 py-5 text-sm text-muted-foreground">
                {t(
                  'auto.components.stats.UsageOverviewPane.noLocalUsageYet',
                  'No local Claude, Codex, OpenCode, or Muse usage found yet. The overview will populate after the next agent session writes token logs.'
                )}
              </div>
            ) : null}

            <div className="mt-4 grid gap-4">
              <UsageTokenFlowCard providers={overview.providers} />
              <UsageMultiMetricCompareCard days={multiMetricDays} />
            </div>
          </>
        ) : null}
      </section>

      {overview.hasAnyData ? <UsageTokenBudgetSection days={budgetDays} /> : null}

      <UsageOverviewProvidersSection
        overview={overview}
        allProvidersKnown={allProvidersKnown}
        fullScanProviderDetails={Boolean(windowNote?.fullScanProviderDetails)}
        knownProviders={knownProviders}
        onEnableProvider={(providerId) => {
          recordFeatureInteraction('usage-tracking')
          if (providerId === 'claude') {
            void enableClaudeUsage()
          } else if (providerId === 'codex') {
            void enableCodexUsage()
          } else if (providerId === 'opencode') {
            void enableOpenCodeUsage()
          } else {
            void enableMuseUsage()
          }
        }}
      />
    </div>
  )
}
