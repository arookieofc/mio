import { Coins } from 'lucide-react'
import type { OpenCodeUsageSnapshot } from '../../../../shared/agent-usage/analytics/opencode-usage-types'
import { LocalUsageDetails } from './LocalUsageDetails'
import {
  LocalUsagePane,
  renderLocalUsageTokenCards,
  type LocalUsagePaneConfig
} from './LocalUsagePane'
import { StatCard } from './StatCard'
import { formatCost } from './usage-formatters'
import { translate } from '@/i18n/i18n'

const config: LocalUsagePaneConfig<OpenCodeUsageSnapshot> = {
  select: (state) => ({
    scanState: state.openCodeUsageScanState,
    failure: state.openCodeUsageFailure,
    summary: state.openCodeUsageSummary,
    daily: state.openCodeUsageDaily,
    modelBreakdown: state.openCodeUsageModelBreakdown,
    projectBreakdown: state.openCodeUsageProjectBreakdown,
    recentSessions: state.openCodeUsageRecentSessions,
    scope: state.openCodeUsageScope,
    range: state.openCodeUsageRange,
    observe: state.observeOpenCodeUsage,
    setEnabled: state.setOpenCodeUsageEnabled,
    refresh: state.refreshOpenCodeUsage,
    setScope: state.setOpenCodeUsageScope,
    setRange: state.setOpenCodeUsageRange,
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
        return translate(
          'auto.components.stats.OpenCodeUsagePane.144a6050e9',
          'All local OpenCode usage'
        )
      }
    }
  ],
  copy: {
    title: (t) =>
      t('auto.components.stats.OpenCodeUsagePane.bea80ceae0', 'OpenCode Usage Tracking'),
    enableLabel: (t) =>
      t('auto.components.stats.OpenCodeUsagePane.f04131b3be', 'Enable OpenCode usage analytics'),
    disabledDescription: (t) =>
      t(
        'auto.components.stats.OpenCodeUsagePane.b8b3522436',
        'Reads local OpenCode usage logs to show token, model, and session stats.'
      ),
    optionsLabel: (t) =>
      t('auto.components.stats.OpenCodeUsagePane.230d6de108', 'OpenCode usage options'),
    refreshAriaLabel: (t) =>
      t('auto.components.stats.OpenCodeUsagePane.bed558df0b', 'Refresh OpenCode usage'),
    emptyMessage: (t) =>
      t(
        'auto.components.stats.OpenCodeUsagePane.bb6363e08c',
        'No local OpenCode usage found yet for this scope.'
      ),
    note: (t) =>
      t(
        'auto.components.stats.OpenCodeUsagePane.e5bb23d85e',
        'Cost comes from the local OpenCode database when the assistant message recorded one.'
      )
  },
  hasAnyData: (scanState, summary) => summary?.hasAnyOpenCodeData ?? scanState.hasAnyOpenCodeData,
  summaryCards: (summary, intlLocale, t) => (
    <>
      {renderLocalUsageTokenCards(summary, intlLocale, t)}
      <StatCard
        label={t('auto.components.stats.OpenCodeUsagePane.15c34d4b08', 'Recorded cost')}
        value={formatCost(summary?.estimatedCostUsd ?? null)}
        icon={<Coins className="size-4" />}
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
        'auto.components.stats.OpenCodeUsagePane.81817a641a',
        'Most recent local OpenCode sessions in this scope.'
      )}
      includeCost
    />
  )
}

export function OpenCodeUsagePane(): React.JSX.Element {
  return <LocalUsagePane config={config} />
}
