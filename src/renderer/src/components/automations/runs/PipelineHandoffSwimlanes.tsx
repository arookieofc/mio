import { useState } from 'react'
import { GitPullRequest, ShieldCheck } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  buildPipelineHandoffSwimlanes,
  type PipelineHandoffSwimlaneInput,
  type PipelineSwimlaneBlock,
  type PipelineSwimlaneGate
} from './pipeline-handoff-swimlanes-model'
import { PipelineHandoffSwimlanesList } from './PipelineHandoffSwimlanesList'
import { PipelineSwimlaneHandoffPath } from './pipeline-swimlane-handoff-path'
import {
  pipelineSwimlaneCompactStatusLabel,
  pipelineSwimlaneStatusLabel as statusLabel
} from './pipeline-swimlane-status-label'

const LANE_LEFT = 132
const LANE_HEIGHT = 54
const HEADER_HEIGHT = 28
const COLUMN_WIDTH = 140
const BLOCK_HEIGHT = 32
const MIN_VISIBLE_COLUMNS = 3
const TRAILING_SPACE = 26

export function PipelineHandoffSwimlanes({
  graph,
  visits,
  tasks,
  workers,
  stopped,
  selectedNodeId,
  onSelectNode,
  target
}: PipelineHandoffSwimlaneInput & {
  selectedNodeId?: string
  onSelectNode: (nodeId: string) => void
  target: RuntimeClientTarget
}) {
  const t = useTranslate()
  const model = buildPipelineHandoffSwimlanes({ graph, visits, tasks, workers, stopped })
  const [selectedBlockId, setSelectedBlockId] = useState<string>()
  const [selectedGateId, setSelectedGateId] = useState<string>()
  const selectedBlock =
    model.blocks.find((block) => block.id === selectedBlockId) ??
    model.blocks.find((block) => block.nodeId === selectedNodeId)
  const selectedGate = model.gates.find((gate) => gate.id === selectedGateId)
  const activeBlock = selectedBlock
  const relatedHandoffs = activeBlock
    ? model.handoffs.filter(
        (handoff) => handoff.fromBlockId === activeBlock.id || handoff.toBlockId === activeBlock.id
      )
    : []
  const highlight = new Set([
    ...(activeBlock ? [activeBlock.id] : []),
    ...relatedHandoffs.flatMap((handoff) => [handoff.fromBlockId, handoff.toBlockId])
  ])
  const laneIndex = new Map(model.lanes.map((lane) => [lane.id, lane.order]))
  const columns = Math.max(MIN_VISIBLE_COLUMNS, model.columnCount)
  const blockWidth = Math.min(112, Math.round(COLUMN_WIDTH * 0.8))
  const svgWidth = LANE_LEFT + columns * COLUMN_WIDTH + TRAILING_SPACE
  const svgHeight = HEADER_HEIGHT + Math.max(1, model.lanes.length) * LANE_HEIGHT
  const laneCenter = (laneId: string) => {
    const index = laneIndex.get(laneId) ?? 0
    return HEADER_HEIGHT + index * LANE_HEIGHT + LANE_HEIGHT / 2
  }
  const columnX = (column: number) => LANE_LEFT + column * COLUMN_WIDTH
  const blockX = (block: PipelineSwimlaneBlock) =>
    columnX(block.column) + (COLUMN_WIDTH - blockWidth) / 2
  const select = (block: PipelineSwimlaneBlock) => {
    setSelectedGateId(undefined)
    setSelectedBlockId(block.id === selectedBlockId ? undefined : block.id)
    onSelectNode(block.nodeId)
  }
  const selectGate = (gate: PipelineSwimlaneGate) => {
    const block = model.blocks.find((item) => item.id === gate.blockId)
    setSelectedBlockId(gate.blockId)
    setSelectedGateId(gate.id)
    if (block) {
      onSelectNode(block.nodeId)
    }
  }
  if (!model.blocks.length) {
    return null
  }
  return (
    <section className="@container min-w-0" data-slot="pipeline-handoff-swimlanes">
      <div className="overflow-hidden rounded-t-lg border border-b-0 border-border/70 bg-card">
        <svg
          role="img"
          aria-label={t(
            'automations.pipeline.swimlanes.aria',
            'Pipeline handoff swimlanes across {{lanes}} roles and {{visits}} visits',
            { lanes: model.lanes.length, visits: model.blocks.length }
          )}
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="block h-auto w-full min-w-[600px] select-none"
        >
          <defs>
            <marker
              id="handoff-arrow"
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 1 1 L 7 4 L 1 7 z" className="fill-muted-foreground" />
            </marker>
            <marker
              id="handoff-arrow-active"
              viewBox="0 0 8 8"
              refX="6.5"
              refY="4"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 1 1 L 7 4 L 1 7 z" className="fill-chart-1" />
            </marker>
          </defs>
          <rect x={0} y={0} width={svgWidth} height={HEADER_HEIGHT} className="fill-muted/60" />
          <line
            x1={0}
            y1={HEADER_HEIGHT}
            x2={svgWidth}
            y2={HEADER_HEIGHT}
            className="stroke-border"
            strokeWidth={1}
          />
          <text
            x={12}
            y={HEADER_HEIGHT / 2 + 3.5}
            className="fill-muted-foreground text-[9px] font-medium tracking-wider uppercase"
          >
            {t('automations.pipeline.swimlanes.laneHeader', 'Role')}
          </text>
          {Array.from({ length: columns }, (_value, column) => {
            const center = columnX(column) + COLUMN_WIDTH / 2
            return (
              <g key={`column-${column}`}>
                <line
                  x1={columnX(column)}
                  y1={0}
                  x2={columnX(column)}
                  y2={svgHeight}
                  className="stroke-border/60"
                  strokeDasharray="3 4"
                />
                <text
                  x={center}
                  y={HEADER_HEIGHT / 2 + 3.5}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[9.5px] font-medium tabular-nums"
                >
                  {column < model.columnCount
                    ? t('automations.pipeline.swimlanes.columnHeader', 'Visit {{column}}', {
                        column: column + 1
                      })
                    : ''}
                </text>
              </g>
            )
          })}
          <line
            x1={columnX(columns)}
            y1={0}
            x2={columnX(columns)}
            y2={svgHeight}
            className="stroke-border/60"
            strokeDasharray="3 4"
          />
          {model.lanes.map((lane, index) => {
            const y = HEADER_HEIGHT + index * LANE_HEIGHT
            return (
              <g key={lane.id}>
                {index % 2 === 0 && (
                  <rect
                    x={0}
                    y={y}
                    width={svgWidth}
                    height={LANE_HEIGHT}
                    className="fill-muted/40"
                  />
                )}
                <line
                  x1={0}
                  y1={y}
                  x2={svgWidth}
                  y2={y}
                  className="stroke-border"
                  strokeWidth={1}
                />
                <line
                  x1={LANE_LEFT}
                  y1={y}
                  x2={LANE_LEFT}
                  y2={y + LANE_HEIGHT}
                  className="stroke-border"
                  strokeWidth={1}
                />
                <text
                  x={12}
                  y={y + LANE_HEIGHT / 2 - 2}
                  className="fill-foreground text-[11px] font-medium"
                >
                  {lane.label}
                </text>
                <text
                  x={12}
                  y={y + LANE_HEIGHT / 2 + 11}
                  className="fill-muted-foreground text-[9.5px]"
                >
                  {lane.role === 'gate'
                    ? t('automations.pipeline.swimlanes.role.gate', 'Gate')
                    : (lane.agent ?? t('automations.pipeline.swimlanes.role.worker', 'Worker'))}
                </text>
              </g>
            )
          })}
          {model.blocks.map((block) => {
            const x = blockX(block)
            const y = laneCenter(block.laneId) - BLOCK_HEIGHT / 2
            const active = highlight.has(block.id)
            const dashed =
              block.status === 'held' ||
              block.status === 'pending' ||
              block.status === 'approved-waiting'
            return (
              <g
                key={block.id}
                role="button"
                tabIndex={0}
                aria-label={`${block.nodeName} · ${t('automations.pipeline.round', 'Round {{round}}', { round: block.round })} · ${statusLabel(t, block)}`}
                className="cursor-pointer focus-visible:outline-none"
                onClick={() => select(block)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    select(block)
                  }
                }}
              >
                <rect
                  x={x}
                  y={y}
                  width={blockWidth}
                  height={BLOCK_HEIGHT}
                  rx={8}
                  className={cn(
                    'transition-colors motion-reduce:transition-none',
                    block.status === 'failed'
                      ? 'fill-destructive/10 stroke-destructive'
                      : block.status === 'held' ||
                          block.status === 'rejected' ||
                          block.status === 'pending' ||
                          block.status === 'approved-waiting'
                        ? 'fill-muted/70 stroke-muted-foreground/60'
                        : block.status === 'completed'
                          ? 'fill-card stroke-border'
                          : 'fill-card stroke-border',
                    active && 'stroke-chart-1'
                  )}
                  strokeDasharray={dashed ? '4 3' : undefined}
                  strokeWidth={active ? 1.6 : 1}
                />
                <rect
                  x={x + 1}
                  y={y + 6}
                  width={2.5}
                  height={BLOCK_HEIGHT - 12}
                  rx={1.25}
                  className={
                    block.status === 'failed'
                      ? 'fill-destructive'
                      : block.status === 'rejected'
                        ? 'fill-destructive/75'
                        : block.status === 'working' || block.status === 'ready'
                          ? 'fill-chart-1'
                          : block.status === 'completed'
                            ? 'fill-chart-3'
                            : block.status === 'held' ||
                                block.status === 'pending' ||
                                block.status === 'approved-waiting'
                              ? 'fill-chart-5'
                              : 'fill-muted-foreground/50'
                  }
                />
                <text x={x + 10} y={y + 13.5} className="fill-foreground text-[10.5px] font-medium">
                  {block.nodeName.length > 13 ? `${block.nodeName.slice(0, 12)}…` : block.nodeName}
                </text>
                <text
                  x={x + 10}
                  y={y + 25}
                  className="fill-muted-foreground text-[9px] tabular-nums"
                >
                  {t('automations.pipeline.swimlanes.roundStatus', 'R{{round}} · {{status}}', {
                    round: block.round,
                    status: pipelineSwimlaneCompactStatusLabel(t, block)
                  })}
                </text>
              </g>
            )
          })}
          {model.handoffs.map((handoff) => (
            <PipelineSwimlaneHandoffPath
              key={handoff.id}
              handoff={handoff}
              blocks={model.blocks}
              highlighted={
                activeBlock !== undefined &&
                (handoff.fromBlockId === activeBlock.id || handoff.toBlockId === activeBlock.id)
              }
              blockWidth={blockWidth}
              blockX={blockX}
              laneCenter={laneCenter}
            />
          ))}
          {model.gates.map((gate) => {
            const block = model.blocks.find((item) => item.id === gate.blockId)
            if (!block) {
              return null
            }
            const cx = blockX(block) + blockWidth - 11
            const cy = laneCenter(block.laneId)
            return (
              <g
                key={gate.id}
                role="img"
                aria-label={
                  gate.kind === 'github'
                    ? t('automations.pipeline.swimlanes.githubGateLabel', 'Pull request gate')
                    : t('automations.pipeline.swimlanes.gateLabel', 'Approval gate')
                }
              >
                <circle
                  cx={cx}
                  cy={cy}
                  r={7.5}
                  className={
                    gate.state === 'pending'
                      ? 'fill-card stroke-chart-5'
                      : 'fill-chart-3/15 stroke-chart-3'
                  }
                  strokeDasharray={gate.state === 'pending' ? '2 2' : undefined}
                />
                {gate.kind === 'github' ? (
                  <GitPullRequest
                    x={cx - 4}
                    y={cy - 4}
                    width={8}
                    height={8}
                    className={gate.state === 'pending' ? 'text-chart-5' : 'text-chart-3'}
                  />
                ) : (
                  <ShieldCheck
                    x={cx - 4}
                    y={cy - 4}
                    width={8}
                    height={8}
                    className={gate.state === 'pending' ? 'text-chart-5' : 'text-chart-3'}
                  />
                )}
              </g>
            )
          })}
        </svg>
      </div>
      <div className="overflow-hidden rounded-b-lg border border-border/70 bg-card">
        <PipelineHandoffSwimlanesList
          model={model}
          activeBlock={activeBlock}
          selectedGate={selectedGate}
          relatedHandoffs={relatedHandoffs}
          onSelectBlock={select}
          onSelectGate={selectGate}
          target={target}
        />
      </div>
    </section>
  )
}
