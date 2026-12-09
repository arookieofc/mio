import type { Translate } from '@/i18n/use-translate'
import { formatUsageCost, formatUsageTokens } from './usage-overview-model'
import type {
  UsageTokenFlowCategoryKey,
  UsageTokenFlowMetric,
  UsageTokenFlowNode
} from './usage-token-flow-model'

export const TOKEN_FLOW_CATEGORY_TONE: Record<UsageTokenFlowCategoryKey, string> = {
  'new-input': 'fill-foreground',
  cache: 'fill-foreground/45',
  output: 'fill-muted-foreground',
  reasoning: 'fill-muted-foreground/45',
  other: 'fill-border'
}

/** Why inline colors: SVG gradient stops resolve `stopColor` values, not Tailwind token classes. */
export const TOKEN_FLOW_CATEGORY_COLOR: Record<UsageTokenFlowCategoryKey, string> = {
  'new-input': 'var(--foreground)',
  cache: 'var(--muted-foreground)',
  output: 'var(--muted-foreground)',
  reasoning: 'var(--border)',
  other: 'var(--border)'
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
  if (node.kind === 'unreported-models') {
    return 'fill-border'
  }
  if (node.kind === 'other-models') {
    return 'fill-muted-foreground/60'
  }
  return node.kind === 'provider' ? 'fill-foreground' : 'fill-foreground/55'
}

export function tokenFlowNodeColor(node: UsageTokenFlowNode | undefined): string {
  if (!node) {
    return 'var(--foreground)'
  }
  if (node.kind === 'category' && node.category) {
    return TOKEN_FLOW_CATEGORY_COLOR[node.category]
  }
  if (node.kind === 'unreported-models' || node.kind === 'other-models') {
    return 'var(--border)'
  }
  return node.kind === 'provider' ? 'var(--foreground)' : 'var(--muted-foreground)'
}
