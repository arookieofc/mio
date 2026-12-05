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

type LocalUsageSnapshot = Omit<UsageSnapshot, 'summary'> & {
  summary: {
    sessions: number
    events: number
    inputTokens: number
    cachedInputTokens: number
    outputTokens: number
    reasoningOutputTokens: number
    totalTokens: number
    topModel: string | null
    topProject: string | null
  }
}

type LocalUsageSelection<Snapshot extends LocalUsageSnapshot> = {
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

export type LocalUsagePaneConfig<Snapshot extends LocalUsageSnapshot> = {
  select: (state: AppState) => LocalUsageSelection<Snapshot>
  scopeOptions: readonly { value: UsageScope; label: string }[]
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
  finalCard: (summary: Snapshot['summary'] | null, intlLocale: string, t: Translate) => ReactNode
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

export function LocalUsagePane<Snapshot extends LocalUsageSnapshot>({
  config
}: {
  config: LocalUsagePaneConfig<Snapshot>
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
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
        summaryCardCount={6}
        summaryGridClassName="md:grid-cols-3"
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
          {scanState.lastScanError
            ? t(
                'auto.components.stats.OpenCodeUsagePane.6cc7782458',
                ' • Last scan error: {{value0}}',
                {
                  value0: scanState.lastScanError
                }
              )
            : ''}
        </>
      }
      isRefreshing={scanState.isScanning}
      hasData={config.hasAnyData(scanState, summary)}
      enableLabel={enableLabel}
      optionsLabel={config.copy.optionsLabel(t)}
      filtersLabel={t('auto.components.stats.OpenCodeUsagePane.01583b30aa', 'Filters')}
      refreshAriaLabel={config.copy.refreshAriaLabel(t)}
      refreshLabel={t('auto.components.stats.OpenCodeUsagePane.603cd138dc', 'Refresh')}
      filterSections={[
        <UsageFilterRadioGroup
          key="scope"
          label={t('auto.components.stats.OpenCodeUsagePane.40d283c837', 'Scope')}
          value={scope}
          options={config.scopeOptions}
          onValueChange={(value) => void setScope(value)}
        />,
        <UsageFilterRadioGroup
          key="range"
          label={t('auto.components.stats.OpenCodeUsagePane.b5ed5c9fd0', 'Range')}
          value={range}
          options={RANGE_OPTIONS.map((value) => ({ value, label: RANGE_LABELS[value] }))}
          onValueChange={(value) => void setRange(value)}
        />
      ]}
      selectionSummary={
        <>
          {config.scopeOptions.find((option) => option.value === scope)?.label} •{' '}
          {RANGE_LABELS[range]}
        </>
      }
      emptyMessage={config.copy.emptyMessage(t)}
      onEnabledChange={handleSetEnabled}
      onRefresh={() => void refresh()}
    >
      <>
        <div className="grid gap-3 md:grid-cols-3">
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
          {config.finalCard(summary, intlLocale, t)}
        </div>
        <p className="px-1 text-xs text-muted-foreground">{config.copy.note(t)}</p>
        {config.details({ daily, modelBreakdown, projectBreakdown, recentSessions, summary }, t)}
      </>
    </UsageTrackingPaneShell>
  )
}
