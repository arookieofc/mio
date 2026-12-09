import { cn } from '@/lib/class-names'
import type {
  PipelineSwimlaneBlock,
  PipelineSwimlaneHandoff
} from './pipeline-handoff-swimlanes-model'

/** Dashed cubic handoff between two visit blocks, so cross-lane routes read as one gesture. */
export function PipelineSwimlaneHandoffPath({
  handoff,
  blocks,
  highlighted,
  blockWidth,
  blockX,
  laneCenter
}: {
  handoff: PipelineSwimlaneHandoff
  blocks: PipelineSwimlaneBlock[]
  highlighted: boolean
  blockWidth: number
  blockX: (block: PipelineSwimlaneBlock) => number
  laneCenter: (laneId: string) => number
}) {
  const from = blocks.find((block) => block.id === handoff.fromBlockId)
  const to = blocks.find((block) => block.id === handoff.toBlockId)
  if (!from || !to) {
    return null
  }
  const x1 = blockX(from) + blockWidth - (from.gate ? 20 : 0)
  const y1 = laneCenter(from.laneId)
  const x2 = blockX(to) - 3
  const y2 = laneCenter(to.laneId)
  const mid = (x1 + x2) / 2
  return (
    <path
      d={`M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`}
      fill="none"
      className={cn(
        highlighted ? 'stroke-chart-1' : 'stroke-muted-foreground/75',
        'transition-[stroke] motion-reduce:transition-none'
      )}
      strokeWidth={highlighted ? 1.8 : 1}
      strokeDasharray={from.gate || to.gate ? '4 3' : undefined}
      markerEnd={highlighted ? 'url(#handoff-arrow-active)' : 'url(#handoff-arrow)'}
    />
  )
}
