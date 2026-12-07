import { useId, useState } from 'react'
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  MiniMap,
  MarkerType,
  type Edge,
  type NodeChange,
  type XYPosition
} from '@xyflow/react'
import '@xyflow/react/dist/base.css'
import './pipeline-map.css'
import { useTranslate } from '@/i18n/use-translate'
import { PipelineMapNode, pipelineNodeKind, type WorkflowMapNode } from './PipelineMapNode'
import { PipelineMapTools } from './PipelineMapTools'
import { CARD_WIDTH, CARD_HEIGHT, COLUMN_SPACING, pipelineMapLayout } from './pipeline-map-layout'
import type { PipelineTopologyProps } from '../PipelineTopology'

const nodeTypes = { workflow: PipelineMapNode }
const routeColor = 'var(--workflow-progress)'
const idleColor = 'var(--muted-foreground)'
const selectedColor = 'var(--foreground)'

function PipelineMapCanvas({
  graph,
  selected,
  onSelect,
  onConnect,
  detail,
  kinds,
  active,
  disabledNodes,
  visits
}: PipelineTopologyProps) {
  const t = useTranslate()
  const instance = useId()
  const layout = pipelineMapLayout(graph)
  const [moved, setMoved] = useState(new Map<string, XYPosition>())
  const nodes: WorkflowMapNode[] = graph.nodes.map((node) => ({
    id: node.id,
    type: 'workflow',
    position: moved.get(node.id) ?? layout.get(node.id)!,
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    data: {
      title: node.name || node.id,
      caption:
        detail?.get(node.id) ||
        node.testGate?.command ||
        node.workerLaunch?.model ||
        node.model ||
        node.prompt ||
        node.id,
      kind: kinds?.get(node.id) ?? pipelineNodeKind(node),
      active: active?.has(node.id) ?? false,
      entry: graph.entry.includes(node.id),
      current: selected === node.id,
      disabled: disabledNodes?.has(node.id) ?? false,
      select: onSelect
    }
  }))
  const routes = new Map(graph.edges.map((edge) => [`${edge.from}:${edge.to}`, edge]))
  const counts = new Map<string, number>()
  for (const visit of visits ?? []) {
    for (const to of visit.next ?? []) {
      const key = `${visit.nodeId}:${to}`
      if (!routes.has(key) && layout.has(visit.nodeId) && layout.has(to)) {
        routes.set(key, { from: visit.nodeId, to })
      }
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  const edges: Edge[] = Array.from(routes, ([id, edge]) => {
    const from = moved.get(edge.from) ?? layout.get(edge.from)
    const to = moved.get(edge.to) ?? layout.get(edge.to)
    const back = from && to && to.x <= from.x
    const selectedRoute = edge.from === selected || edge.to === selected
    const count = counts.get(id)
    const returnRoute = (layout.get(edge.to)?.x ?? 0) <= (layout.get(edge.from)?.x ?? 0)
    const color = count
      ? routeColor
      : returnRoute
        ? 'var(--status-warning-text)'
        : selectedRoute
          ? selectedColor
          : 'var(--chart-2)'
    const condition = selectedRoute && edge.when
    const label = condition && condition.length > 22 ? `${condition.slice(0, 21)}…` : condition
    return {
      id,
      source: edge.from,
      target: edge.to,
      type: 'smoothstep',
      sourceHandle: back ? 'return-out' : null,
      targetHandle: back ? 'return-in' : null,
      label: count ? `×${count}` : label || undefined,
      ariaLabel: [edge.from, edge.to, edge.when].filter(Boolean).join(' · '),
      labelStyle: { fill: 'var(--foreground)' },
      labelBgStyle: { fill: 'var(--card)' },
      style: {
        stroke: color,
        strokeWidth: count || selectedRoute ? 2.5 : 1.5,
        strokeDasharray: returnRoute ? '5 3' : undefined
      },
      markerEnd: { type: MarkerType.ArrowClosed, color }
    }
  })
  function moveNodes(changes: NodeChange<WorkflowMapNode>[]) {
    const moves = changes.flatMap((change) =>
      change.type === 'position' && change.position ? [[change.id, change.position] as const] : []
    )
    if (moves.length) {
      setMoved((previous) => new Map([...previous, ...moves]))
    }
  }
  const reset = () => {
    setMoved(new Map())
    if (!nodes.length) {
      return undefined
    }
    const points = [...layout.values()]
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y)
    const x = Math.min(...xs),
      y = Math.min(...ys)
    return {
      x,
      y,
      width: Math.max(...xs) - x + CARD_WIDTH,
      height: Math.max(...ys) - y + CARD_HEIGHT
    }
  }
  return (
    <section
      aria-label={t('automations.pipeline.graph', 'Task graph')}
      data-workflow-map=""
      className="@container/map min-w-0 overflow-hidden rounded-lg border bg-background"
    >
      <PipelineMapTools nodes={nodes} onReset={reset} />
      <div className="h-80 min-w-0 bg-muted/20">
        <ReactFlow<WorkflowMapNode>
          id={instance}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={moveNodes}
          fitView
          fitViewOptions={{
            padding: 0.15,
            maxZoom: 1,
            nodes: nodes.filter((n) => n.position.x < 3 * COLUMN_SPACING)
          }}
          minZoom={0.05}
          maxZoom={2}
          nodesFocusable={false}
          edgesFocusable={false}
          elementsSelectable={false}
          deleteKeyCode={null}
          nodesConnectable={Boolean(onConnect)}
          onConnect={(connection) => onConnect?.(connection.source, connection.target)}
          isValidConnection={(connection) =>
            !edges.some((e) => e.source === connection.source && e.target === connection.target)
          }
          nodeClickDistance={4}
          nodeDragThreshold={4}
          zoomOnDoubleClick={false}
        >
          <Background color="var(--border)" gap={16} size={1.5} />
          {nodes.length > 1 && (
            <MiniMap
              pannable
              zoomable
              ariaLabel={t('automations.map.overview', 'Workflow overview')}
              className="hidden overflow-hidden rounded border @md/map:block"
              style={{ width: 98, height: 58, backgroundColor: 'var(--card)' }}
              maskColor="color-mix(in srgb, var(--muted) 55%, transparent)"
              maskStrokeColor="var(--border)"
              nodeColor={(n) => (active?.has(n.id) ? routeColor : idleColor)}
            />
          )}
        </ReactFlow>
      </div>
    </section>
  )
}

export default function PipelineMap(props: PipelineTopologyProps) {
  return (
    <ReactFlowProvider>
      <PipelineMapCanvas {...props} />
    </ReactFlowProvider>
  )
}
