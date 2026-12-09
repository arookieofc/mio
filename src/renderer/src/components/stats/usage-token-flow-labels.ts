import type { Translate } from '@/i18n/use-translate'
import { formatUsageCost, formatUsageTokens } from './usage-overview-model'
import type { UsageProviderId } from './usage-overview-types'
import type {
  UsageTokenFlowCategoryKey,
  UsageTokenFlowMetric,
  UsageTokenFlowNode
} from './usage-token-flow-model'

const PROVIDER_TONE: Record<UsageProviderId, string> = {
  claude: 'fill-chart-1',
  codex: 'fill-chart-3',
  opencode: 'fill-chart-2',
  muse: 'fill-chart-4'
}

const PROVIDER_COLOR: Record<UsageProviderId, string> = {
  claude: 'var(--chart-1)',
  codex: 'var(--chart-3)',
  opencode: 'var(--chart-2)',
  muse: 'var(--chart-4)'
}

export const TOKEN_FLOW_CATEGORY_TONE: Record<UsageTokenFlowCategoryKey, string> = {
  'new-input': 'fill-chart-1',
  cache: 'fill-muted-foreground/55',
  output: 'fill-chart-3',
  reasoning: 'fill-chart-4',
  other: 'fill-muted-foreground/35'
}

/** Why inline colors: SVG gradient stops resolve `stopColor` values, not Tailwind token classes. */
export const TOKEN_FLOW_CATEGORY_COLOR: Record<UsageTokenFlowCategoryKey, string> = {
  'new-input': 'var(--chart-1)',
  cache: 'var(--muted-foreground)',
  output: 'var(--chart-3)',
  reasoning: 'var(--chart-4)',
  other: 'var(--muted-foreground)'
}

const CATEGORY_LABEL_KEY: Record<UsageTokenFlowCategoryKey, [string, string]> = {
  'new-input': ['components.stats.usageTokenFlow.categoryNewInput', 'New input'],
  cache: ['components.stats.usageTokenFlow.categoryCache', 'Cache'],
  output: ['components.stats.usageTokenFlow.categoryOutput', 'Output'],
  reasoning: ['components.stats.usageTokenFlow.categoryReasoning', 'Reasoning'],
  other: ['components.stats.usageTokenFlow.categoryOther', 'Unattributed']
}

export function formatTokenFlowMetric(
  value: number,
  metric: UsageTokenFlowMetric,
  intlLocale: string,
  tokensLabel: string
): string {
  return metric === 'cost'
    ? formatUsageCost(value)
    : `${formatUsageTokens(value, intlLocale)} ${tokensLabel}`
}

export function tokenFlowNodeLabel(node: UsageTokenFlowNode, t: Translate): string {
  if (node.kind === 'category' && node.category) {
    return t(...CATEGORY_LABEL_KEY[node.category])
  }
  if (node.kind === 'other-models') {
    return t('components.stats.usageTokenFlow.otherModels', 'Other models ({{count}})', {
      count: node.count ?? 0
    })
  }
  if (node.kind === 'unreported-models') {
    return t('components.stats.usageTokenFlow.unreportedModels', 'Unreported models')
  }
  return node.label
}

export function tokenFlowNodeTone(node: UsageTokenFlowNode): string {
  if (node.kind === 'category' && node.category) {
    return TOKEN_FLOW_CATEGORY_TONE[node.category]
  }
  if (node.kind === 'unreported-models' || node.kind === 'other-models') {
    return 'fill-muted-foreground/45'
  }
  if (node.providerId) {
    return PROVIDER_TONE[node.providerId]
  }
  return 'fill-chart-2'
}

export function tokenFlowNodeColor(node: UsageTokenFlowNode | undefined): string {
  if (!node) {
    return 'var(--chart-2)'
  }
  if (node.kind === 'category' && node.category) {
    return TOKEN_FLOW_CATEGORY_COLOR[node.category]
  }
  if (node.kind === 'unreported-models' || node.kind === 'other-models') {
    return 'var(--muted-foreground)'
  }
  if (node.providerId) {
    return PROVIDER_COLOR[node.providerId]
  }
  return 'var(--chart-2)'
}
