import {
  Activity,
  Coins,
  DatabaseZap,
  FolderKanban,
  Gauge,
  Sparkles,
  Waypoints
} from 'lucide-react'
import type {
  ClaudeUsageRange,
  ClaudeUsageScope,
  ClaudeUsageSnapshot
} from '../../../../shared/agent-usage/analytics/claude-usage-types'
import { ClaudeUsageDetails } from './ClaudeUsageDetails'
import { LocalUsagePane, type LocalUsagePaneConfig } from './LocalUsagePane'
import { ShareUsageButton } from './ShareUsageButton'
import { StatCard } from './StatCard'
import { formatCost, formatTokens } from './usage-formatters'
import { unpricedCostLabel } from './unpriced-cost-label'
import { translate } from '@/i18n/i18n'

const SCOPE_OPTIONS: { value: ClaudeUsageScope; label: string }[] = [
  {
    value: 'mio',
    get label() {
      return translate('auto.components.stats.ClaudeUsagePane.4f8368c272', 'Mio worktrees only')
    }
  },
  {
    value: 'all',
    get label() {
      return translate('auto.components.stats.ClaudeUsagePane.5ce4842c2c', 'All local Claude usage')
    }
  }
]
const RANGE_LABELS: Record<ClaudeUsageRange, string> = {
  get '7d'() {
    return translate('auto.components.stats.ClaudeUsagePane.rangeLast7Days', 'Last 7 days')
  },
  get '30d'() {
    return translate('auto.components.stats.ClaudeUsagePane.rangeLast30Days', 'Last 30 days')
  },
  get '90d'() {
    return translate('auto.components.stats.ClaudeUsagePane.rangeLast90Days', 'Last 90 days')
  },
  get all() {
    return translate('auto.components.stats.ClaudeUsagePane.rangeAllTime', 'All time')
  }
}

const config: LocalUsagePaneConfig<ClaudeUsageSnapshot> = {
  select: (state) => ({
    scanState: state.claudeUsageScanState,
    failure: state.claudeUsageFailure,
    summary: state.claudeUsageSummary,
    daily: state.claudeUsageDaily,
    modelBreakdown: state.claudeUsageModelBreakdown,
    projectBreakdown: state.claudeUsageProjectBreakdown,
    recentSessions: state.claudeUsageRecentSessions,
    scope: state.claudeUsageScope,
    range: state.claudeUsageRange,
    observe: state.observeClaudeUsage,
    setEnabled: state.setClaudeUsageEnabled,
    refresh: state.refreshClaudeUsage,
    setScope: state.setClaudeUsageScope,
    setRange: state.setClaudeUsageRange,
    recordFeatureInteraction: state.recordFeatureInteraction
  }),
  scopeOptions: SCOPE_OPTIONS,
  rangeLabels: RANGE_LABELS,
  controlCopy: {
    scanError: (t, error) =>
      t('auto.components.stats.ClaudeUsagePane.2d41fd45c6', ' • Last scan error: {{value0}}', {
        value0: error
      }),
    filters: (t) => t('auto.components.stats.ClaudeUsagePane.dd29209b21', 'Filters'),
    refresh: (t) => t('auto.components.stats.ClaudeUsagePane.8d18bbb771', 'Refresh'),
    scope: (t) => t('auto.components.stats.ClaudeUsagePane.f61cffb9c8', 'Scope'),
    range: (t) => t('auto.components.stats.ClaudeUsagePane.505be9aac4', 'Range')
  },
  summaryGrid: { cardCount: 8, className: '@md:grid-cols-2 @4xl:grid-cols-4' },
  copy: {
    title: (t) => t('auto.components.stats.ClaudeUsagePane.6afacbee37', 'Claude Usage Tracking'),
    enableLabel: (t) =>
      t('auto.components.stats.ClaudeUsagePane.424cd50412', 'Enable Claude usage analytics'),
    disabledDescription: (t) =>
      t(
        'auto.components.stats.ClaudeUsagePane.0cb1a36d7d',
        'Reads local Claude usage logs to show token, model, and session stats.'
      ),
    optionsLabel: (t) =>
      t('auto.components.stats.ClaudeUsagePane.e9bf9fce0e', 'Claude usage options'),
    refreshAriaLabel: (t) =>
      t('auto.components.stats.ClaudeUsagePane.c5b9b344d0', 'Refresh Claude usage'),
    emptyMessage: (t) =>
      t(
        'auto.components.stats.ClaudeUsagePane.7dde9331fd',
        'No local Claude usage found yet for this scope.'
      ),
    note: (t) =>
      t(
        'auto.components.stats.ClaudeUsagePane.51ae85fa00',
        'Cache reuse rate is calculated as cache read tokens / (input tokens + cache read tokens).'
      )
  },
  hasAnyData: (scanState, summary) => summary?.hasAnyClaudeData ?? scanState.hasAnyClaudeData,
  summaryCards: (summary, intlLocale, t) => (
    <>
      <StatCard
        label={t('auto.components.stats.ClaudeUsagePane.ea71fae8fc', 'Input tokens')}
        value={formatTokens(summary?.inputTokens ?? 0, intlLocale)}
        icon={<Sparkles className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.ClaudeUsagePane.2b8a2f14aa', 'Output tokens')}
        value={formatTokens(summary?.outputTokens ?? 0, intlLocale)}
        icon={<Activity className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.ClaudeUsagePane.268cf0af51', 'Cache read')}
        value={formatTokens(summary?.cacheReadTokens ?? 0, intlLocale)}
        icon={<DatabaseZap className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.ClaudeUsagePane.b786fb4a70', 'Cache write')}
        value={formatTokens(summary?.cacheWriteTokens ?? 0, intlLocale)}
        icon={<Waypoints className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.ClaudeUsagePane.1634c4f404', 'Cache reuse rate')}
        value={
          summary?.cacheReuseRate !== null && summary?.cacheReuseRate !== undefined
            ? `${Math.round(summary.cacheReuseRate * 100)}%`
            : 'n/a'
        }
        icon={<Gauge className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.ClaudeUsagePane.8cc23be4a3', 'Zero-cache-read turns')}
        value={
          summary && summary.turns > 0
            ? `${Math.round((summary.zeroCacheReadTurns / summary.turns) * 100)}%`
            : 'n/a'
        }
        icon={<DatabaseZap className="size-4" />}
      />
      <StatCard
        label={t('auto.components.stats.ClaudeUsagePane.0f3e696ca9', 'Sessions / Turns')}
        value={`${(summary?.sessions ?? 0).toLocaleString(intlLocale)} / ${(summary?.turns ?? 0).toLocaleString(intlLocale)}`}
        icon={<FolderKanban className="size-4" />}
      />
      <StatCard
        label={unpricedCostLabel(
          t('auto.components.stats.ClaudeUsagePane.b26d4ddb58', 'Est. API-equivalent cost'),
          summary,
          t
        )}
        value={formatCost(summary?.estimatedCostUsd ?? null)}
        icon={<Coins className="size-4" />}
      />
    </>
  ),
  share: (summary, daily, range) => (
    <ShareUsageButton provider="claude" summary={summary} daily={daily} range={range} />
  ),
  details: (data) => <ClaudeUsageDetails {...data} />
}

export function ClaudeUsagePane(): React.JSX.Element {
  return <LocalUsagePane config={config} />
}
