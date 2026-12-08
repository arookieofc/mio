import { Activity, Brain, Coins, DatabaseZap, FolderKanban, Sparkles } from 'lucide-react'
import type {
  CodexUsageRange,
  CodexUsageScope,
  CodexUsageSnapshot
} from '../../../../shared/agent-usage/analytics/codex-usage-types'
import { CodexUsageDetails } from './CodexUsageDetails'
import { LocalUsagePane, type LocalUsagePaneConfig } from './LocalUsagePane'
import { ShareUsageButton } from './ShareUsageButton'
import { StatCard } from './StatCard'
import { formatCost, formatTokens } from './usage-formatters'
import { unpricedCostLabel } from './unpriced-cost-label'
import { translate } from '@/i18n/i18n'

const SCOPE_OPTIONS: { value: CodexUsageScope; label: string }[] = [
  {
    value: 'mio',
    get label() {
      return translate('auto.components.stats.CodexUsagePane.201766b754', 'Mio worktrees only')
    }
  },
  {
    value: 'all',
    get label() {
      return translate('auto.components.stats.CodexUsagePane.4fe8820098', 'All local Codex usage')
    }
  }
]
const RANGE_LABELS: Record<CodexUsageRange, string> = {
  get '7d'() {
    return translate('auto.components.stats.CodexUsagePane.rangeLast7Days', 'Last 7 days')
  },
  get '30d'() {
    return translate('auto.components.stats.CodexUsagePane.rangeLast30Days', 'Last 30 days')
  },
  get '90d'() {
    return translate('auto.components.stats.CodexUsagePane.rangeLast90Days', 'Last 90 days')
  },
  get all() {
    return translate('auto.components.stats.CodexUsagePane.rangeAllTime', 'All time')
  }
}

const config: LocalUsagePaneConfig<CodexUsageSnapshot> = {
  select: (state) => ({
    scanState: state.codexUsageScanState,
    failure: state.codexUsageFailure,
    summary: state.codexUsageSummary,
    daily: state.codexUsageDaily,
    modelBreakdown: state.codexUsageModelBreakdown,
    projectBreakdown: state.codexUsageProjectBreakdown,
    recentSessions: state.codexUsageRecentSessions,
    scope: state.codexUsageScope,
    range: state.codexUsageRange,
    observe: state.observeCodexUsage,
    setEnabled: state.setCodexUsageEnabled,
    refresh: state.refreshCodexUsage,
    setScope: state.setCodexUsageScope,
    setRange: state.setCodexUsageRange,
    recordFeatureInteraction: state.recordFeatureInteraction
  }),
  scopeOptions: SCOPE_OPTIONS,
  rangeLabels: RANGE_LABELS,
  controlCopy: {
    scanError: (t, error) =>
      t('auto.components.stats.CodexUsagePane.8a6655f7a2', ' • Last scan error: {{value0}}', {
        value0: error
      }),
    filters: (t) => t('auto.components.stats.CodexUsagePane.1af1a39b2f', 'Filters'),
    refresh: (t) => t('auto.components.stats.CodexUsagePane.3022cda443', 'Refresh'),
    scope: (t) => t('auto.components.stats.CodexUsagePane.6d68e8399a', 'Scope'),
    range: (t) => t('auto.components.stats.CodexUsagePane.89162e019b', 'Range')
  },
  copy: {
    title: (t) => t('auto.components.stats.CodexUsagePane.408210470c', 'Codex Usage Tracking'),
    enableLabel: (t) =>
      t('auto.components.stats.CodexUsagePane.f7c1affbd5', 'Enable Codex usage analytics'),
    disabledDescription: (t) =>
      t(
        'auto.components.stats.CodexUsagePane.13badcd8f2',
        'Reads local Codex usage logs to show token, model, and session stats.'
      ),
    optionsLabel: (t) =>
      t('auto.components.stats.CodexUsagePane.70b5b8581f', 'Codex usage options'),
    refreshAriaLabel: (t) =>
      t('auto.components.stats.CodexUsagePane.ec4d270e2c', 'Refresh Codex usage'),
    emptyMessage: (t) =>
      t(
        'auto.components.stats.CodexUsagePane.4c865393b4',
        'No local Codex usage found yet for this scope.'
      ),
    note: (t) =>
      t(
        'auto.components.stats.CodexUsagePane.94ac1f1ee7',
        'Reasoning tokens are shown for visibility, but cost is calculated from uncached input, cached input, and output only.'
      )
  },
  hasAnyData: (scanState, summary) => summary?.hasAnyCodexData ?? scanState.hasAnyCodexData,
  summaryCards: (summary, intlLocale, t) => {
    const costCardLabel = unpricedCostLabel(
      t('auto.components.stats.CodexUsagePane.1a18fbd56b', 'Est. API-equivalent cost'),
      summary,
      t
    )
    return (
      <>
        <StatCard
          label={t('auto.components.stats.CodexUsagePane.e365eaa6fd', 'Input tokens')}
          value={formatTokens(summary?.inputTokens ?? 0, intlLocale)}
          icon={<Sparkles className="size-4" />}
        />
        <StatCard
          label={t('auto.components.stats.CodexUsagePane.5d8eba87bd', 'Output tokens')}
          value={formatTokens(summary?.outputTokens ?? 0, intlLocale)}
          icon={<Activity className="size-4" />}
        />
        <StatCard
          label={t('auto.components.stats.CodexUsagePane.a9ac0f423a', 'Cached input')}
          value={formatTokens(summary?.cachedInputTokens ?? 0, intlLocale)}
          icon={<DatabaseZap className="size-4" />}
        />
        <StatCard
          label={t('auto.components.stats.CodexUsagePane.6e18146e9b', 'Reasoning output')}
          value={formatTokens(summary?.reasoningOutputTokens ?? 0, intlLocale)}
          icon={<Brain className="size-4" />}
        />
        <StatCard
          label={t('auto.components.stats.CodexUsagePane.907b31865f', 'Sessions / Events')}
          value={`${(summary?.sessions ?? 0).toLocaleString(intlLocale)} / ${(summary?.events ?? 0).toLocaleString(intlLocale)}`}
          icon={<FolderKanban className="size-4" />}
        />
        <StatCard
          label={costCardLabel}
          value={formatCost(summary?.estimatedCostUsd ?? null)}
          icon={<Coins className="size-4" />}
        />
      </>
    )
  },
  share: (summary, daily, range) => (
    <ShareUsageButton provider="codex" summary={summary} daily={daily} range={range} />
  ),
  details: (data) => <CodexUsageDetails {...data} />
}

export function CodexUsagePane(): React.JSX.Element {
  return <LocalUsagePane config={config} />
}
