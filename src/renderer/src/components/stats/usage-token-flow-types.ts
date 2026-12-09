import type { UsageProviderId } from './usage-overview-types'

export type UsageTokenFlowMetric = 'tokens' | 'cost'

export type UsageTokenFlowCategoryKey = 'new-input' | 'cache' | 'output' | 'reasoning' | 'other'

export type UsageTokenFlowNodeKind =
  | 'provider'
  | 'model'
  | 'category'
  | 'other-models'
  | 'unreported-models'

export type UsageTokenFlowNode = {
  id: string
  kind: UsageTokenFlowNodeKind
  column: 0 | 1 | 2
  label: string
  value: number
  share: number
  providerId?: UsageProviderId
  category?: UsageTokenFlowCategoryKey
  count?: number
  x: number
  y: number
  width: number
  height: number
}

export type UsageTokenFlowLink = {
  id: string
  source: string
  target: string
  value: number
  share: number
  path: string
  apportioned: boolean
}

export type UsageTokenFlowProjection = {
  metric: UsageTokenFlowMetric
  nodes: UsageTokenFlowNode[]
  links: UsageTokenFlowLink[]
  columns: [UsageTokenFlowNode[], UsageTokenFlowNode[], UsageTokenFlowNode[]]
  totalValue: number
  height: number
  isEmpty: boolean
}

export type UsageTokenFlowAvailability = {
  hasTokens: boolean
  hasCost: boolean
  unpricedProviderCount: number
}

export const USAGE_TOKEN_FLOW_VIEW_WIDTH = 720
export const NODE_WIDTH = 132
export const COLUMN_X = [12, 294, 576] as const
export const NODE_VERTICAL_PAD = 4
export const CATEGORY_ORDER: UsageTokenFlowCategoryKey[] = [
  'new-input',
  'cache',
  'output',
  'reasoning',
  'other'
]

export function safeTokenFlowValue(value: number | null | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}

export function roundTokenFlowValue(value: number): number {
  return Math.round(value * 100) / 100
}
