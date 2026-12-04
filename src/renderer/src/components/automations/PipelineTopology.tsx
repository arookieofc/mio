import { useId } from 'react'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { PipelineGraph } from '../../../../shared/automations/automation-pipeline'

type Props = {
  graph: PipelineGraph
  selected?: string
  onSelect: (id: string) => void
  disabledNodes?: Set<string>
  detail?: Map<string, string>
  active?: Set<string>
}

const nodeWidth = 152
const rowHeight = 68
const nodeHeight = 44

// Reuse a side lane once its previous edge has cleared the next edge's endpoints.
function edgeLanes(graph: PipelineGraph) {
  const index = new Map(graph.nodes.map((node, i) => [node.id, i]))
  const ends: { left: number[]; right: number[] } = { left: [], right: [] }
  const edges = graph.edges
    .map((edge) => ({ ...edge, start: index.get(edge.from)!, end: index.get(edge.to)! }))
    .sort((a, b) => Math.min(a.start, a.end) - Math.min(b.start, b.end))
    .map((edge) => {
      const back = edge.end <= edge.start
      const lanes = back ? ends.left : ends.right
      let lane = lanes.findIndex((end) => end < Math.min(edge.start, edge.end))
      if (lane === -1) {
        lane = lanes.length
      }
      lanes[lane] = Math.max(edge.start, edge.end)
      return { ...edge, back, lane }
    })
  return { edges, left: ends.left.length, right: ends.right.length }
}

export function PipelineTopology({
  graph,
  selected,
  onSelect,
  disabledNodes,
  detail,
  active
}: Props) {
  const t = useTranslate()
  const arrow = useId()
  const { edges, left, right } = edgeLanes(graph)
  const x = 18 + left * 14
  const width = x + nodeWidth + right * 14 + 18
  const height = graph.nodes.length * rowHeight
  return (
    <div
      role="group"
      aria-label={t('automations.pipeline.graph', 'Task graph')}
      className="scrollbar-sleek max-h-96 overflow-auto rounded-md border bg-muted/30"
    >
      <div className="relative mx-auto" style={{ width, height }}>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 text-muted-foreground"
          width={width}
          height={height}
        >
          <defs>
            <marker
              id={arrow}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M0 0 L8 4 L0 8 z" fill="currentColor" />
            </marker>
          </defs>
          {edges.map(({ from, to, start, end, when, back, lane }) => {
            const side = back ? x : x + nodeWidth
            const rail = side + (back ? -1 : 1) * (14 + 14 * lane)
            const y1 = start * rowHeight + rowHeight / 2 + 9
            const y2 = end * rowHeight + rowHeight / 2 - 9
            return (
              <path
                key={`${from}:${to}`}
                d={`M ${side} ${y1} H ${rail} V ${y2} H ${side + (back ? -2 : 2)}`}
                fill="none"
                stroke="currentColor"
                strokeLinejoin="round"
                strokeWidth={from === selected ? 2 : 1.25}
                strokeDasharray={back ? '4 2' : undefined}
                markerEnd={`url(#${arrow})`}
              >
                <title>
                  {from} → {to}
                  {when && ` · ${when}`}
                </title>
              </path>
            )
          })}
        </svg>
        {graph.nodes.map((node, i) => (
          <Button
            key={node.id}
            variant={selected === node.id || active?.has(node.id) ? 'secondary' : 'outline'}
            aria-pressed={selected === node.id}
            disabled={disabledNodes?.has(node.id)}
            size="sm"
            className="absolute overflow-hidden"
            style={{
              left: x,
              top: i * rowHeight + (rowHeight - nodeHeight) / 2,
              width: nodeWidth,
              height: nodeHeight
            }}
            onClick={() => onSelect(node.id)}
          >
            <span className="flex w-full flex-col items-start">
              <span className="flex w-full items-center gap-1.5">
                {graph.entry.includes(node.id) && (
                  <LogIn
                    aria-label={t('automations.pipeline.entry', 'Entry')}
                    className="size-3 shrink-0"
                  />
                )}
                <span className="truncate">{node.name || node.id}</span>
              </span>
              {detail?.get(node.id) && (
                <span className="max-w-full shrink-0 truncate text-xs font-normal text-muted-foreground">
                  {detail.get(node.id)}
                </span>
              )}
            </span>
          </Button>
        ))}
      </div>
    </div>
  )
}
