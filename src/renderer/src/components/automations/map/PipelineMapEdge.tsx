import { BaseEdge, getSmoothStepPath, Position, type Edge, type EdgeProps } from '@xyflow/react'
import { RotateCcw } from 'lucide-react'
import type { PipelineLoopReentryEdge } from '../pipeline-loop-reentry-model'

export type PipelineMapEdgeData = {
  loop?: PipelineLoopReentryEdge
  loopLabel?: string
  onSelectRound?: (taskId: string) => void
}

export function PipelineMapEdge(props: EdgeProps<Edge<PipelineMapEdgeData>>) {
  const returning = props.sourcePosition === Position.Bottom
  const [path, x, y] = getSmoothStepPath({
    ...props,
    borderRadius: 10,
    offset: returning ? 30 : 20
  })
  const width = Math.min(192, Math.max(32, Math.abs(props.targetX - props.sourceX) - 12))
  const loop = props.data?.loop
  return (
    <>
      <BaseEdge id={props.id} path={path} markerEnd={props.markerEnd} style={props.style} />
      {loop && props.data?.onSelectRound && (
        <foreignObject x={x - width / 2} y={returning ? y + 4 : y - 26} width={width} height={24}>
          <div className="flex justify-center">
            <button
              type="button"
              data-workflow-loop-chip=""
              title={
                props.data.loopLabel ??
                loop.rounds.map((round) => `Round ${round.round}`).join(' · ')
              }
              onClick={() => {
                const round = loop.rounds.at(-1)
                if (round) {
                  props.data?.onSelectRound?.(round.taskId)
                }
              }}
              onPointerDown={(event) => event.stopPropagation()}
              className="inline-flex items-center gap-1 rounded border border-border bg-card px-1.5 text-xs font-medium leading-5 text-card-foreground tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
            >
              <RotateCcw aria-hidden="true" className="size-3" />
              {loop.count}
            </button>
          </div>
        </foreignObject>
      )}
      {typeof props.label === 'string' && (
        <foreignObject x={x - width / 2} y={returning ? y + 4 : y - 26} width={width} height={24}>
          <div className="flex justify-center">
            <span
              data-workflow-edge-label=""
              title={props.label}
              className="truncate rounded border bg-card px-1.5 text-xs font-medium leading-5 text-card-foreground tabular-nums"
            >
              {props.label}
            </span>
          </div>
        </foreignObject>
      )}
    </>
  )
}
