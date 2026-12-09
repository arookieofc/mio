import type { UsageProviderOverview } from './usage-overview-types'
import {
  apportionTokenFlowCategories,
  buildTokenFlowBucket,
  buildTokenFlowModelGroup,
  providerTokenTotal,
  type TokenFlowBucket,
  type TokenFlowModelGroup
} from './usage-token-flow-buckets'
import { assignTokenFlowRibbonGeometry, layoutTokenFlowColumn } from './usage-token-flow-geometry'
import {
  CATEGORY_ORDER,
  NODE_WIDTH,
  roundTokenFlowValue,
  safeTokenFlowValue,
  type UsageTokenFlowAvailability,
  type UsageTokenFlowLink,
  type UsageTokenFlowMetric,
  type UsageTokenFlowNode,
  type UsageTokenFlowProjection
} from './usage-token-flow-types'

export type {
  UsageTokenFlowAvailability,
  UsageTokenFlowCategoryKey,
  UsageTokenFlowLink,
  UsageTokenFlowMetric,
  UsageTokenFlowNode,
  UsageTokenFlowNodeKind,
  UsageTokenFlowProjection
} from './usage-token-flow-types'
export { USAGE_TOKEN_FLOW_VIEW_WIDTH } from './usage-token-flow-types'

const MIN_CONTENT_HEIGHT = 180
const NODE_GAP = 8
const MIN_NODE_HEIGHT = 16

export function getUsageTokenFlowAvailability(
  providers: readonly UsageProviderOverview[]
): UsageTokenFlowAvailability {
  let hasTokens = false
  let hasCost = false
  let unpricedProviderCount = 0
  for (const provider of providers) {
    if (providerTokenTotal(provider) <= 0) {
      continue
    }
    hasTokens = true
    if (safeTokenFlowValue(provider.estimatedCostUsd) > 0) {
      hasCost = true
    } else {
      unpricedProviderCount += 1
    }
  }
  return { hasTokens, hasCost, unpricedProviderCount }
}

function buildProviderNode(bucket: TokenFlowBucket): UsageTokenFlowNode {
  return {
    id: `provider:${bucket.provider.id}`,
    kind: 'provider',
    column: 0,
    label: bucket.provider.label,
    value: bucket.value,
    share: 0,
    providerId: bucket.provider.id,
    x: 0,
    y: 0,
    width: NODE_WIDTH,
    height: 0
  }
}

function buildCategoryNodes(buckets: TokenFlowBucket[]): UsageTokenFlowNode[] {
  return CATEGORY_ORDER.flatMap((category) => {
    const value = buckets.reduce((sum, bucket) => sum + (bucket.categories.get(category) ?? 0), 0)
    return value > 0
      ? [
          {
            id: `category:${category}`,
            kind: 'category' as const,
            column: 2 as const,
            label: '',
            value,
            share: 0,
            category,
            x: 0,
            y: 0,
            width: NODE_WIDTH,
            height: 0
          }
        ]
      : []
  })
}

function orderedModelNodes(groups: TokenFlowModelGroup[]): UsageTokenFlowNode[] {
  const providerIndex = new Map<string, number>(
    groups.map((group) => [group.providerId, group.providerOrder])
  )
  return groups
    .flatMap((group) => [
      ...group.models,
      ...(group.other ? [group.other] : []),
      ...(group.unreported ? [group.unreported] : [])
    ])
    .sort(
      (left, right) =>
        (providerIndex.get(left.providerId ?? '') ?? 0) -
          (providerIndex.get(right.providerId ?? '') ?? 0) ||
        right.value - left.value ||
        left.label.localeCompare(right.label)
    )
}

function buildLinks(
  buckets: TokenFlowBucket[],
  providerNodes: UsageTokenFlowNode[],
  groups: TokenFlowModelGroup[],
  metric: UsageTokenFlowMetric,
  totalValue: number,
  ids: Set<string>
): UsageTokenFlowLink[] {
  const links: UsageTokenFlowLink[] = []
  const shareOf = (value: number): number => (totalValue > 0 ? value / totalValue : 0)
  for (let index = 0; index < buckets.length; index++) {
    const bucket = buckets[index]
    const providerNode = providerNodes[index]
    const group = groups[index]
    const owned = [
      ...group.models,
      ...(group.other ? [group.other] : []),
      ...(group.unreported ? [group.unreported] : [])
    ]
    for (const modelNode of owned) {
      links.push({
        id: `${providerNode.id}->${modelNode.id}`,
        source: providerNode.id,
        target: modelNode.id,
        value: modelNode.value,
        share: shareOf(modelNode.value),
        path: '',
        apportioned: false
      })
      if (metric !== 'tokens') {
        continue
      }
      const categories = apportionTokenFlowCategories(
        modelNode.value,
        bucket.value,
        bucket.categories
      )
      for (const [category, value] of categories) {
        const targetId = `category:${category}`
        if (value > 0 && ids.has(targetId)) {
          links.push({
            id: `${modelNode.id}->${targetId}`,
            source: modelNode.id,
            target: targetId,
            value,
            share: shareOf(value),
            path: '',
            apportioned: true
          })
        }
      }
    }
  }
  return links.filter(
    (link) =>
      Number.isFinite(link.value) && link.value > 0 && ids.has(link.source) && ids.has(link.target)
  )
}

export function buildUsageTokenFlow(
  providers: readonly UsageProviderOverview[],
  metric: UsageTokenFlowMetric
): UsageTokenFlowProjection {
  const buckets = providers
    .map((provider) => buildTokenFlowBucket(provider, metric))
    .filter((bucket): bucket is TokenFlowBucket => bucket !== null)
    .sort(
      (left, right) =>
        right.value - left.value || left.provider.label.localeCompare(right.provider.label)
    )
  const totalValue = buckets.reduce((sum, bucket) => sum + bucket.value, 0)
  const providerNodes = buckets.map(buildProviderNode)
  const groups = buckets.map((bucket, order) => buildTokenFlowModelGroup(bucket, order, metric))
  const categoryNodes = metric === 'tokens' ? buildCategoryNodes(buckets) : []
  const modelNodes = orderedModelNodes(groups)
  const columnCount = Math.max(providerNodes.length, modelNodes.length, categoryNodes.length, 1)
  const contentHeight = Math.max(
    MIN_CONTENT_HEIGHT,
    columnCount * MIN_NODE_HEIGHT + (columnCount - 1) * NODE_GAP + (columnCount <= 6 ? 72 : 32)
  )
  const height = roundTokenFlowValue(22 + contentHeight + 10)
  layoutTokenFlowColumn(providerNodes, 0, contentHeight, totalValue)
  // Why: a cost flow ends at the model column; spanning the full width keeps the text scale stable.
  layoutTokenFlowColumn(modelNodes, metric === 'cost' ? 2 : 1, contentHeight, totalValue)
  layoutTokenFlowColumn(categoryNodes, 2, contentHeight, totalValue)
  const nodes = [...providerNodes, ...modelNodes, ...categoryNodes]
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const links = buildLinks(buckets, providerNodes, groups, metric, totalValue, new Set(byId.keys()))
  assignTokenFlowRibbonGeometry(links, byId, nodes)
  return {
    metric,
    nodes,
    links,
    columns: [providerNodes, modelNodes, categoryNodes],
    totalValue,
    height,
    isEmpty: totalValue <= 0 || providerNodes.length === 0
  }
}
