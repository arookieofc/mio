import { Sigma } from 'lucide-react'
import type { MuseUsageSnapshot } from '../../../../shared/agent-usage/analytics/muse-usage-types'
import { LocalUsageDetails } from './LocalUsageDetails'
import {
  LocalUsagePane,
  renderLocalUsageTokenCards,
  type LocalUsagePaneConfig
} from './LocalUsagePane'
import { StatCard } from './StatCard'
import { formatTokens } from './usage-formatters'
import { translate } from '@/i18n/i18n'

const config: LocalUsagePaneConfig<MuseUsageSnapshot> = {
  select: (state) => ({
    scanState: state.museUsageScanState,
    failure: state.museUsageFailure,
    summary: state.museUsageSummary,
    daily: state.museUsageDaily,
    modelBreakdown: state.museUsageModelBreakdown,
    projectBreakdown: state.museUsageProjectBreakdown,
    recentSessions: state.museUsageRecentSessions,
    scope: state.museUsageScope,
    range: state.museUsageRange,
    observe: state.observeMuseUsage,
    setEnabled: state.setMuseUsageEnabled,
    refresh: state.refreshMuseUsage,
    setScope: state.setMuseUsageScope,
    setRange: state.setMuseUsageRange,
    recordFeatureInteraction: state.recordFeatureInteraction
  }),
  scopeOptions: [
    {
      value: 'mio',
      get label() {
        return translate('auto.components.stats.OpenCodeUsagePane.e04c58327c', 'Mio worktrees only')
      }
    },
    {
      value: 'all',
      get label() {
        return translate('auto.components.stats.MuseUsagePane.scopeAll', 'All local Muse usage')
      }
    }
  ],
  copy: {
    title: (t) => t('auto.components.stats.MuseUsagePane.title', 'Muse Usage Tracking'),
    enableLabel: (t) =>
      t('auto.components.stats.MuseUsagePane.enableLabel', 'Enable Muse usage analytics'),
    disabledDescription: (t) =>
      t(
        'auto.components.stats.MuseUsagePane.disabledDescription',
        'Reads local Muse session logs to show token, model, and session stats.'
      ),
    optionsLabel: (t) =>
      t('auto.components.stats.MuseUsagePane.optionsLabel', 'Muse usage options'),
    refreshAriaLabel: (t) =>
      t('auto.components.stats.MuseUsagePane.refreshAriaLabel', 'Refresh Muse usage'),
    emptyMessage: (t) =>
      t(
        'auto.components.stats.MuseUsagePane.emptyMessage',
        'No local Muse usage found yet for this scope.'
      ),
    note: (t) =>
      t(
        'auto.components.stats.MuseUsagePane.noCostNote',
        'Muse session logs record tokens but not cost, so no cost estimate is shown.'
      )
  },
  hasAnyData: (scanState, summary) => summary?.hasAnyMuseData ?? scanState.hasAnyMuseData,
  summaryCards: (summary, intlLocale, t) => (
    <>
      {renderLocalUsageTokenCards(summary, intlLocale, t)}
      <StatCard
        label={t('auto.components.stats.UsageOverviewPane.3887b94ce5', 'Total tokens')}
        value={formatTokens(summary?.totalTokens ?? 0, intlLocale)}
        icon={<Sigma className="size-4" />}
      />
    </>
  ),
  details: ({ daily, modelBreakdown, projectBreakdown, recentSessions, summary }, t) => (
    <LocalUsageDetails
      daily={daily}
      modelBreakdown={modelBreakdown}
      projectBreakdown={projectBreakdown}
      recentSessions={recentSessions}
      summary={summary}
      recentSessionsDescription={t(
        'auto.components.stats.MuseUsagePane.recentSessionsDescription',
        'Most recent local Muse sessions in this scope.'
      )}
      reasoningIncludedInOutput
    />
  )
}

export function MuseUsagePane(): React.JSX.Element {
  return <LocalUsagePane config={config} />
}
