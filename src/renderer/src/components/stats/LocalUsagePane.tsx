import type { ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { Activity, Brain, DatabaseZap, FolderKanban, Sparkles } from 'lucide-react'
import type { AppState } from '../../store/types'
import { useAppStore } from '../../store'
import type { UsageFailure, UsageSnapshot } from '../../store/slices/usage/usage-provider-types'
import { useUsageObservation } from '../../store/slices/usage/use-usage-observation'
import { usageFailureMessage } from './usage-failure-message'
import { ClaudeUsageLoadingState } from './ClaudeUsageLoadingState'
import { StatCard } from './StatCard'
import { UsageFilterRadioGroup, UsageTrackingPaneShell } from './UsageTrackingPaneShell'
import { formatTokens, formatUpdatedAt } from './usage-formatters'
import { translate } from '@/i18n/i18n'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'

type UsageScope = 'mio' | 'all'
type UsageRange = '7d' | '30d' | '90d' | 'all'
type Copy = (t: Translate) => string

type LocalUsageTokenSummary = {
  sessions: number
  events: number
  inputTokens: number
  cachedInputTokens: number
  outputTokens: number
  reasoningOutputTokens: number
}

type LocalUsageSelection<Snapshot extends UsageSnapshot> = {
  scanState: Snapshot['scanState'] | null
  failure: UsageFailure | null
  summary: Snapshot['summary'] | null
  daily: Snapshot['daily']
  modelBreakdown: Snapshot['modelBreakdown']
  projectBreakdown: Snapshot['projectBreakdown']
  recentSessions: Snapshot['recentSessions']
  scope: UsageScope
  range: UsageRange
  observe: () => () => void
  setEnabled: (enabled: boolean) => Promise<void>
  refresh: () => Promise<void>
  setScope: (scope: UsageScope) => Promise<void>
  setRange: (range: UsageRange) => Promise<void>
  recordFeatureInteraction: AppState['recordFeatureInteraction']
}

type UsageControlCopy = {
  scanError: (t: Translate, error: string) => string
  filters: Copy
  refresh: Copy
  scope: Copy
  range: Copy
}

export type LocalUsagePaneConfig<Snapshot extends UsageSnapshot> = {
  select: (state: AppState) => LocalUsageSelection<Snapshot>
  scopeOptions: readonly { value: UsageScope; label: string }[]
  rangeLabels?: Record<UsageRange, string>
  controlCopy?: UsageControlCopy
  summaryGrid?: { cardCount: number; className: string }
  copy: {
    title: Copy
    enableLabel: Copy
    disabledDescription: Copy
    optionsLabel: Copy
    refreshAriaLabel: Copy
    emptyMessage: Copy
    note: Copy
  }
  hasAnyData: (scanState: Snapshot['scanState'], summary: Snapshot['summary'] | null) => boolean
  summaryCards: (summary: Snapshot['summary'] | null, intlLocale: string, t: Translate) => ReactNode
  share?: (summary: Snapshot['summary'], daily: Snapshot['daily'], range: UsageRange) => ReactNode
  details: (
    data: {
      daily: Snapshot['daily']
      modelBreakdown: Snapshot['modelBreakdown']
      projectBreakdown: Snapshot['projectBreakdown']
      recentSessions: Snapshot['recentSessions']
      summary: Snapshot['summary'] | null
    },
    t: Translate
  ) => ReactNode
}

const RANGE_OPTIONS: UsageRange[] = ['7d', '30d', '90d', 'all']
const CONTROL_COPY: UsageControlCopy = {
  scanError: (t, error) =>
    t('auto.components.stats.OpenCodeUsagePane.6cc7782458', ' • Last scan error: {{value0}}', {
      value0: error
    }),
  filters: (t) => t('auto.components.stats.OpenCodeUsagePane.01583b30aa', 'Filters'),
  refresh: (t) => t('auto.components.stats.OpenCodeUsagePane.603cd138dc', 'Refresh'),
  scope: (t) => t('auto.components.stats.OpenCodeUsagePane.40d283c837', 'Scope'),
  range: (t) => t('auto.components.stats.OpenCodeUsagePane.b5ed5c9fd0', 'Range')
}
const RANGE_LABELS: Record<UsageRange, string> = {
  get '7d'() {
    return translate('auto.components.stats.OpenCodeUsagePane.rangeLast7Days', 'Last 7 days')
  },
  get '30d'() {
    return translate('auto.components.stats.OpenCodeUsagePane.rangeLast30Days', 'Last 30 days')
  },
  get '90d'() {
    return translate('auto.components.stats.OpenCodeUsagePane.rangeLast90Days', 'Last 90 days')
  },
  get all() {
    return translate('auto.components.stats.OpenCodeUsagePane.rangeAllTime', 'All time')
  }
}

export function LocalUsagePane<Snapshot extends UsageSnapshot>({
  config
}: {
  config: LocalUsagePaneConfig<Snapshot>
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const {
    controlCopy = CONTROL_COPY,
    rangeLabels = RANGE_LABELS,
    summaryGrid = { cardCount: 6, className: 'md:grid-cols-3' }
  } = config
  const {
    scanState,
    failure,
    summary,
    daily,
    modelBreakdown,
    projectBreakdown,
    recentSessions,
    scope,
    range,
    observe,
    setEnabled,
    refresh,
    setScope,
    setRange,
    recordFeatureInteraction
  } = useAppStore(useShallow(config.select))
  useUsageObservation(observe)

  const failureMessage = usageFailureMessage(failure, t)
  const title = config.copy.title(t)
  const enableLabel = config.copy.enableLabel(t)
  const handleSetEnabled = (enabled: boolean): void => {
    recordFeatureInteraction('usage-tracking')
    void setEnabled(enabled)
  }

  if (!scanState?.enabled) {
    return (
      <UsageTrackingPaneShell
        enabled={false}
        failure={failureMessage}
        stateKnown={scanState !== null}
        retry={{ label: t('usage.failure.retry', 'Refresh'), onRefresh: refresh }}
        title={title}
        disabledDescription={config.copy.disabledDescription(t)}
        enableLabel={enableLabel}
        onEnabledChange={handleSetEnabled}
      />
    )
  }

  if (
    !failureMessage &&
    !summary &&
    (scanState.isScanning || scanState.lastScanCompletedAt === null)
  ) {
    return (
      <ClaudeUsageLoadingState
        title={title}
        summaryCardCount={summaryGrid.cardCount}
        summaryGridClassName={summaryGrid.className}
      />
    )
  }

  return (
    <UsageTrackingPaneShell
      enabled
      failure={failureMessage}
      title={title}
      status={
        <>
          {formatUpdatedAt(scanState.lastScanCompletedAt, t, intlLocale)}
          {scanState.lastScanError ? controlCopy.scanError(t, scanState.lastScanError) : ''}
        </>
      }
      isRefreshing={scanState.isScanning}
      hasData={config.hasAnyData(scanState, summary)}
      enableLabel={enableLabel}
      optionsLabel={config.copy.optionsLabel(t)}
      filtersLabel={controlCopy.filters(t)}
      refreshAriaLabel={config.copy.refreshAriaLabel(t)}
      refreshLabel={controlCopy.refresh(t)}
      filterSections={[
        <UsageFilterRadioGroup
          key="scope"
          label={controlCopy.scope(t)}
          value={scope}
          options={config.scopeOptions}
          onValueChange={(value) => void setScope(value)}
        />,
        <UsageFilterRadioGroup
          key="range"
          label={controlCopy.range(t)}
          value={range}
          options={RANGE_OPTIONS.map((value) => ({ value, label: rangeLabels[value] }))}
          onValueChange={(value) => void setRange(value)}
        />
      ]}
      selectionSummary={
        <>
          {config.scopeOptions.find((option) => option.value === scope)?.label} •{' '}
          {rangeLabels[range]}
        </>
      }
      emptyMessage={config.copy.emptyMessage(t)}
      onEnabledChange={handleSetEnabled}
      onRefresh={() => void refresh()}
      headerAction={summary && daily.length > 0 ? config.share?.(summary, daily, range) : undefined}
    >
      <>
        <div className={`grid gap-3 ${summaryGrid.className}`}>
          {config.summaryCards(summary, intlLocale, t)}
        </div>
        <p className="px-1 text-xs text-muted-foreground">{config.copy.note(t)}</p>
        {config.details({ daily, modelBreakdown, projectBreakdown, recentSessions, summary }, t)}
      </>
    </UsageTrackingPaneShell>
  )
}

export function renderLocalUsageTokenCards(
  summary: LocalUsageTokenSummary | null,
  intlLocale: string,
  t: Translate
): React.JSX.Element {
  return (
    <>
      <StatCard
        label={t('auto.components.stats.OpenCodeUsagePane.d637a892ed', 'Input tokens')}
        value={formatTokens(summary?.inputTokens ?? 0, intlLocale)}
        icon={<Sparkles className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.OpenCodeUsagePane.7aa4d8ce35', 'Output tokens')}
        value={formatTokens(summary?.outputTokens ?? 0, intlLocale)}
        icon={<Activity className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.OpenCodeUsagePane.603504ee3b', 'Cached input')}
        value={formatTokens(summary?.cachedInputTokens ?? 0, intlLocale)}
        icon={<DatabaseZap className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.OpenCodeUsagePane.5a65d68b77', 'Reasoning output')}
        value={formatTokens(summary?.reasoningOutputTokens ?? 0, intlLocale)}
        icon={<Brain className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.OpenCodeUsagePane.7e9433469a', 'Sessions / Events')}
        value={`${(summary?.sessions ?? 0).toLocaleString(intlLocale)} / ${(summary?.events ?? 0).toLocaleString(intlLocale)}`}
        icon={<FolderKanban className="size-4" />}
      />
    </>
  )
}
