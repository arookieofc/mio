import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type {
  AutomationPipelineGraph,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import {
  pipelineLoopReentryEdges,
  pipelineLoopReentryKey,
  type PipelineLoopReentryReason
} from '../pipeline-loop-reentry-model'

/** Renders clickable re-entry loop badges and recent round selectors above the pipeline trace views. */
export function PipelineRunLoopChips({
  graph,
  visits,
  tasks,
  selectedNodeId,
  selectedRoundTask,
  nodeName,
  roundLabel,
  onSelectLoop,
  onSelectRound
}: {
  graph: AutomationPipelineGraph
  visits: readonly PipelineVisit[]
  tasks: readonly { id: string; status: string }[]
  selectedNodeId: string | undefined
  selectedRoundTask: string | undefined
  nodeName: (id: string) => string
  roundLabel: (round: number) => string
  onSelectLoop: (nodeId: string) => void
  onSelectRound: (nodeId: string, taskId: string) => void
}): React.JSX.Element | null {
  const t = useTranslate()
  const loopEdges = pipelineLoopReentryEdges({
    graph,
    visits,
    taskStatuses: new Map(tasks.map((task) => [task.id, task.status]))
  }).filter((edge) => edge.count > 0)

  if (loopEdges.length === 0) {
    return null
  }

  const reasonLabels: Record<PipelineLoopReentryReason, string> = {
    hold: t('automations.pipeline.loop.reasonHold', 'Paused for input'),
    'test-failed': t('automations.pipeline.test.failed', 'Tests failed'),
    failed: t('automations.pipeline.activity.workerFailed', 'Worker failed'),
    route: t('automations.pipeline.loop.reasonRoute', 'Routed back')
  }

  return (
    <ul
      aria-label={t('automations.pipeline.loop.title', 'Re-entry loops')}
      className="flex flex-wrap items-center gap-1.5 text-xs"
    >
      {loopEdges.map((loop) => (
        <li key={pipelineLoopReentryKey(loop)} className="flex items-center gap-1">
          <Button
            size="xs"
            variant="outline"
            aria-pressed={selectedNodeId === loop.to}
            title={t('automations.pipeline.loop.edgeTitle', '{{from}} → {{to}}', {
              from: nodeName(loop.from),
              to: nodeName(loop.to)
            })}
            onClick={() => onSelectLoop(loop.to)}
          >
            <RotateCcw aria-hidden="true" className="size-3" />
            {loop.count}
            <span className="sr-only">
              {t('automations.pipeline.loop.countLabel', '{{count}} re-entries', {
                count: loop.count,
                defaultValue_one: '{{count}} re-entry'
              })}
            </span>
          </Button>
          {loop.rounds.slice(-3).map((round) => (
            <Button
              key={round.taskId}
              size="xs"
              variant="ghost"
              aria-pressed={selectedRoundTask === round.taskId}
              title={round.reasons.map((reason) => reasonLabels[reason]).join(' · ')}
              onClick={() => onSelectRound(loop.to, round.taskId)}
            >
              {roundLabel(round.round)}
            </Button>
          ))}
          {loop.workerRetries > 0 && (
            <span className="text-muted-foreground tabular-nums">
              {t('automations.pipeline.loop.workerRetries', '{{count}} worker retries', {
                count: loop.workerRetries,
                defaultValue_one: '{{count}} worker retry'
              })}
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
