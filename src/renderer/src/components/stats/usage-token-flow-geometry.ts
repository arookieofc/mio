import {
  COLUMN_X,
  NODE_VERTICAL_PAD,
  NODE_WIDTH,
  roundTokenFlowValue,
  type UsageTokenFlowLink,
  type UsageTokenFlowNode
} from './usage-token-flow-types'

const NODE_GAP = 4
const MIN_NODE_HEIGHT = 24
const TOP_PAD = 22

export function layoutTokenFlowColumn(
  nodes: UsageTokenFlowNode[],
  column: 0 | 1 | 2,
  contentHeight: number,
  totalValue: number
): void {
  if (nodes.length === 0) {
    return
  }
  const available = contentHeight - NODE_GAP * (nodes.length - 1)
  const floor = Math.min(MIN_NODE_HEIGHT, available / nodes.length)
  const extra = Math.max(0, available - floor * nodes.length)
  const columnTotal = nodes.reduce((sum, node) => sum + node.value, 0)
  let cursor = TOP_PAD
  for (const node of nodes) {
    const height = floor + (columnTotal > 0 ? (node.value / columnTotal) * extra : 0)
    node.column = column
    node.x = COLUMN_X[column]
    node.y = roundTokenFlowValue(cursor)
    node.width = NODE_WIDTH
    node.height = roundTokenFlowValue(height)
    node.share = totalValue > 0 ? node.value / totalValue : 0
    cursor += height + NODE_GAP
  }
}

export function assignTokenFlowRibbonGeometry(
  links: UsageTokenFlowLink[],
  byId: Map<string, UsageTokenFlowNode>,
  nodes: UsageTokenFlowNode[]
): void {
  const nodeOrder = new Map(nodes.map((node, index) => [node.id, index]))
  const outTotals = new Map<string, number>()
  const inTotals = new Map<string, number>()
  for (const link of links) {
    outTotals.set(link.source, (outTotals.get(link.source) ?? 0) + link.value)
    inTotals.set(link.target, (inTotals.get(link.target) ?? 0) + link.value)
  }
  const ordered = [...links].sort(
    (left, right) =>
      (nodeOrder.get(left.source) ?? 0) - (nodeOrder.get(right.source) ?? 0) ||
      (nodeOrder.get(left.target) ?? 0) - (nodeOrder.get(right.target) ?? 0)
  )
  const outOffsets = new Map<string, number>()
  const inOffsets = new Map<string, number>()
  for (const link of ordered) {
    const source = byId.get(link.source)
    const target = byId.get(link.target)
    if (!source || !target) {
      continue
    }
    const sourceContent = Math.max(0, source.height - NODE_VERTICAL_PAD * 2)
    const targetContent = Math.max(0, target.height - NODE_VERTICAL_PAD * 2)
    const sourceTotal = outTotals.get(source.id) ?? 0
    const targetTotal = inTotals.get(target.id) ?? 0
    const sourceThickness = sourceTotal > 0 ? (link.value / sourceTotal) * sourceContent : 0
    const targetThickness = targetTotal > 0 ? (link.value / targetTotal) * targetContent : 0
    const sy0 = source.y + NODE_VERTICAL_PAD + (outOffsets.get(source.id) ?? 0)
    const ty0 = target.y + NODE_VERTICAL_PAD + (inOffsets.get(target.id) ?? 0)
    outOffsets.set(source.id, (outOffsets.get(source.id) ?? 0) + sourceThickness)
    inOffsets.set(target.id, (inOffsets.get(target.id) ?? 0) + targetThickness)
    const sy1 = sy0 + sourceThickness
    const ty1 = ty0 + targetThickness
    const x0 = source.x + source.width
    const x1 = target.x
    const mx = (x0 + x1) / 2
    const round = roundTokenFlowValue
    link.path = [
      `M ${round(x0)} ${round(sy0)}`,
      `C ${round(mx)} ${round(sy0)}, ${round(mx)} ${round(ty0)}, ${round(x1)} ${round(ty0)}`,
      `L ${round(x1)} ${round(ty1)}`,
      `C ${round(mx)} ${round(ty1)}, ${round(mx)} ${round(sy1)}, ${round(x0)} ${round(sy1)}`,
      'Z'
    ].join(' ')
  }
}
