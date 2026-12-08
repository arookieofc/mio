import { BaseEdge, getSmoothStepPath, Position, type EdgeProps } from '@xyflow/react'

export function PipelineMapEdge(props: EdgeProps) {
  const returning = props.sourcePosition === Position.Bottom
  const [path, x, y] = getSmoothStepPath({
    ...props,
    borderRadius: 10,
    offset: returning ? 30 : 20
  })
  const width = Math.min(192, Math.max(32, Math.abs(props.targetX - props.sourceX) - 12))
  return (
    <>
      <BaseEdge id={props.id} path={path} markerEnd={props.markerEnd} style={props.style} />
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
