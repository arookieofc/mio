import { useMemo, useState } from 'react'
import { Route, RotateCcw, ZoomIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiNarrowDuration } from '@/i18n/relative-time-format'
import { cn } from '@/lib/class-names'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RunTask } from './PipelineRunTrace'
import {
  projectPipelineTimeline,
  type PipelineInterval,
  type PipelineTimelineSpan
} from './pipeline-critical-path-model'

const EMPTY_WORKERS: readonly OrchestrationSessionWorker[] = []

function IntervalBar({
  interval,
  window,
  critical,
  kind,
  onSelect
}: {
  interval: PipelineInterval
  window: PipelineInterval
  critical: boolean
  kind: PipelineTimelineSpan['kind']
  onSelect: () => void
}) {
  const point = interval.start === interval.end
  if (
    point
      ? interval.end < window.start || interval.start > window.end
      : interval.end <= window.start || interval.start >= window.end
  ) {
    return null
  }
  const scale = 100 / (window.end - window.start || 1)
  const x = (Math.max(interval.start, window.start) - window.start) * scale
  const end = (Math.min(interval.end, window.end) - window.start) * scale
  const width = end - x
  const barTone =
    kind === 'visit' && critical
      ? 'fill-chart-5/30 stroke-chart-5 stroke-2'
      : kind === 'worker'
        ? 'fill-chart-3/30 stroke-chart-3'
        : kind === 'test'
          ? 'fill-chart-4/30 stroke-chart-4'
          : 'fill-chart-2/25 stroke-chart-2'
  const lineTone =
    kind === 'visit' && critical
      ? 'stroke-chart-5 stroke-2'
      : kind === 'worker'
        ? 'stroke-chart-3 stroke-2'
        : kind === 'test'
          ? 'stroke-chart-4 stroke-2'
          : 'stroke-chart-2 stroke-2'
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      className="block h-6 w-full overflow-visible"
    >
      <rect
        x={x}
        y={0}
        width={width}
        height={24}
        className="cursor-pointer fill-transparent"
        onClick={onSelect}
      />
      {width > 0 ? (
        <rect
          x={x}
          y={kind === 'worker' ? 8 : 5}
          width={width}
          height={kind === 'worker' ? 8 : 14}
          rx="0.8"
          ry="3"
          vectorEffect="non-scaling-stroke"
          className={cn('pointer-events-none', barTone)}
        />
      ) : (
        <line
          x1={x}
          x2={x}
          y1={5}
          y2={19}
          vectorEffect="non-scaling-stroke"
          className={cn('cursor-pointer', lineTone)}
          onClick={onSelect}
        />
      )}
    </svg>
  )
}

export function PipelineRunFlameTimeline({
  pipeline,
  tasks,
  workers = EMPTY_WORKERS,
  selected,
  onSelect
}: {
  pipeline: PipelineExecution
  tasks: readonly RunTask[]
  workers?: readonly OrchestrationSessionWorker[]
  selected?: string
  onSelect: (taskId: string) => void
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [zoomed, setZoomed] = useState<string>()
  const { spans, window, criticalPath } = useMemo(
    () => projectPipelineTimeline(pipeline.visits, tasks, workers),
    [pipeline.visits, tasks, workers]
  )
  const nodeNames = new Map(pipeline.graph.nodes.map((node) => [node.id, node.name ?? node.id]))
  const zoom = spans.find(({ id }) => id === zoomed)?.interval
  const visible = zoom ?? window
  const zoomTarget = spans.find(
    ({ visit, interval }) => visit.taskId === selected && interval && interval.end > interval.start
  )
  const duration = (milliseconds: number) =>
    formatUiNarrowDuration(milliseconds / 1000, 'second', locale)
  const title = t('automations.pipeline.flame.title', 'Visit timeline')
  const labelFor = ({ kind, visit, agent }: PipelineTimelineSpan) => {
    switch (kind) {
      case 'visit':
        return (
          <span className="flex flex-wrap items-baseline gap-x-1.5">
            <span>{nodeNames.get(visit.nodeId) ?? visit.nodeId}</span>
            <span className="whitespace-nowrap font-normal text-muted-foreground">
              {t('automations.pipeline.round', 'Round {{round}}', { round: visit.round })}
            </span>
          </span>
        )
      case 'worker':
        return agent
          ? t('automations.pipeline.flame.agent', 'Worker · {{agent}}', { agent })
          : t('automations.pipeline.flame.worker', 'Worker')
      case 'test':
        return t('automations.pipeline.flame.test', 'Recorded test')
    }
  }
  const pathLabel = {
    known: t('automations.pipeline.flame.critical', 'Dependency critical path'),
    'missing-time': t(
      'automations.pipeline.flame.incomplete',
      'Critical path needs complete visit timings.'
    ),
    cycle: t(
      'automations.pipeline.flame.cycle',
      'Critical path unavailable: visit dependencies contain a cycle.'
    ),
    'missing-parent': t(
      'automations.pipeline.flame.parent',
      'Critical path unavailable: a parent visit is missing.'
    ),
    'duplicate-visit': t(
      'automations.pipeline.flame.duplicate',
      'Critical path unavailable: visit IDs are duplicated.'
    )
  }[criticalPath.state]
  return (
    <section
      aria-label={title}
      className="@container min-w-0 overflow-hidden rounded-xl border border-border/70 bg-card text-card-foreground shadow-xs"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="grid gap-1">
          <h4 className="text-sm font-medium">{title}</h4>
          {spans.length > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {criticalPath.state === 'known' && (
                <Route aria-hidden="true" className="size-3.5 shrink-0 text-chart-5" />
              )}
              {pathLabel}
              {criticalPath.state === 'known' && (
                <span className="font-mono tabular-nums">{duration(criticalPath.durationMs)}</span>
              )}
            </p>
          )}
        </div>
        {visible && (
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              disabled={!zoomTarget || zoomTarget.id === zoomed}
              onClick={() => setZoomed(zoomTarget?.id)}
            >
              <ZoomIn aria-hidden="true" />
              {t('automations.pipeline.flame.zoom', 'Zoom to visit')}
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              title={t('automations.pipeline.flame.reset', 'Reset timeline zoom')}
              aria-label={t('automations.pipeline.flame.reset', 'Reset timeline zoom')}
              disabled={!zoom}
              onClick={() => setZoomed(undefined)}
            >
              <RotateCcw aria-hidden="true" />
            </Button>
          </div>
        )}
      </header>
      {!visible && (
        <p className="px-3 pb-3 text-xs text-muted-foreground">
          {t('automations.pipeline.flame.empty', 'No complete intervals were recorded.')}
        </p>
      )}
      {spans.length > 0 && (
        <div className="scrollbar-sleek max-h-96 overflow-auto border-t border-border">
          <table
            aria-label={title}
            className="w-full table-fixed border-separate border-spacing-0 text-xs"
          >
            <thead className="sticky top-0 z-10 bg-card text-muted-foreground">
              <tr>
                <th
                  scope="col"
                  className="w-2/5 border-b border-border/60 bg-muted/30 px-3 py-2 text-left font-medium"
                >
                  {t('automations.pipeline.flame.span', 'Visit or worker')}
                </th>
                <th
                  scope="col"
                  className="border-b border-border/60 bg-muted/30 px-2 py-2 text-left font-medium"
                >
                  {visible && window ? (
                    <div className="flex justify-between gap-1 font-mono tabular-nums">
                      <span className="sr-only">
                        {t('automations.pipeline.flame.interval', 'Recorded interval')}
                      </span>
                      <span>{duration(visible.start - window.start)}</span>
                      <span className="hidden @sm:inline">
                        {duration((visible.start + visible.end) / 2 - window.start)}
                      </span>
                      <span>{duration(visible.end - window.start)}</span>
                    </div>
                  ) : (
                    t('automations.pipeline.flame.interval', 'Recorded interval')
                  )}
                </th>
                <th
                  scope="col"
                  className="w-16 border-b border-border/60 bg-muted/30 px-3 py-2 text-right font-medium @sm:w-20"
                >
                  {t('automations.pipeline.flame.elapsed', 'Elapsed')}
                </th>
              </tr>
            </thead>
            <tbody>
              {spans.map((span) => {
                const taskId = span.visit.taskId
                const chosen = selected === taskId
                const cpm =
                  criticalPath.state === 'known' && span.kind === 'visit'
                    ? criticalPath.visits.get(taskId)
                    : undefined
                const pick = () => onSelect(taskId)
                return (
                  <tr
                    key={span.id}
                    data-current={chosen || undefined}
                    className="data-[current=true]:bg-accent [&:not(:last-child)>td]:border-b [&>td]:border-border/60"
                  >
                    <td className={cn('px-2 py-0.5', span.kind !== 'visit' && 'pl-4')}>
                      <button
                        type="button"
                        aria-pressed={chosen}
                        className={cn(
                          'flex min-h-7 w-full cursor-pointer items-center justify-start gap-1 rounded-md px-1 py-1 text-left font-medium wrap-anywhere transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11 motion-reduce:transition-none [&>svg]:size-3 [&>svg]:shrink-0',
                          span.kind !== 'visit' && 'font-normal text-muted-foreground'
                        )}
                        onClick={pick}
                      >
                        {cpm?.critical && <Route aria-hidden="true" className="text-chart-5" />}
                        {labelFor(span)}
                        {cpm?.critical && <span className="sr-only">{pathLabel}</span>}
                      </button>
                    </td>
                    <td className="relative px-2 text-muted-foreground">
                      {span.interval && visible && window ? (
                        <>
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 left-1/2 hidden border-l border-dashed border-border @sm:block"
                          />
                          <span className="sr-only">
                            {t('automations.pipeline.flame.startOffset', 'Starts at {{time}}', {
                              time: duration(span.interval.start - window.start)
                            })}
                          </span>
                          <IntervalBar
                            interval={span.interval}
                            window={visible}
                            critical={!!cpm?.critical}
                            kind={span.kind}
                            onSelect={pick}
                          />
                        </>
                      ) : span.missing === 'clock' ? (
                        t('automations.pipeline.flame.clock', 'Host clock unverified')
                      ) : (
                        t('automations.pipeline.flame.timeMissing', 'Timing unavailable')
                      )}
                    </td>
                    <td className="px-3 text-right font-mono tabular-nums">
                      {span.interval ? duration(span.interval.end - span.interval.start) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
