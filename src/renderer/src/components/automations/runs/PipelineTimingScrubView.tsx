import { useState } from 'react'
import { Activity, HelpCircle } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { formatUiNarrowDuration } from '@/i18n/relative-time-format'
import { cn } from '@/lib/class-names'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RunTask } from './PipelineRunTrace'
import {
  pipelineTimingAtFraction,
  pipelineTimingFraction,
  projectPipelineTiming,
  type PipelineTimingEntry
} from './pipeline-timing-scrub-model'

const EMPTY_WORKERS: readonly OrchestrationSessionWorker[] = []
const SCRUB_STEPS = 1000

function kindLabel(t: Translate, entry: PipelineTimingEntry, round: number): string {
  switch (entry.kind) {
    case 'visit':
      return t('automations.pipeline.timing.visit', '{{node}} · round {{round}}', {
        node: entry.label,
        round
      })
    case 'test':
      return t('automations.pipeline.timing.test', '{{node}} test', { node: entry.label })
    case 'worker':
      return entry.agent
        ? t('automations.pipeline.timing.worker', '{{agent}} worker', { agent: entry.agent })
        : t('automations.pipeline.timing.workerUnknown', 'Worker')
  }
}

export function PipelineTimingScrubView({
  pipeline,
  tasks,
  workers = EMPTY_WORKERS,
  onSelect
}: {
  pipeline: PipelineExecution
  tasks: readonly RunTask[]
  workers?: readonly OrchestrationSessionWorker[]
  onSelect?: (taskId: string) => void
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [position, setPosition] = useState<number>()
  const nodeNames = new Map(pipeline.graph.nodes.map((node) => [node.id, node.name ?? node.id]))
  const projection = projectPipelineTiming(pipeline.visits, tasks, workers, nodeNames)
  const window = projection.window
  // Until the user scrubs, show the latest observed instant: that is a recorded fact, not a guess.
  const snapshot =
    position === undefined
      ? pipelineTimingAtFraction(projection, 1)
      : pipelineTimingAtFraction(projection, position / SCRUB_STEPS)
  const title = t('automations.pipeline.timing.title', 'Concurrent activity')
  const duration = (milliseconds: number) =>
    formatUiNarrowDuration(Math.max(0, milliseconds) / 1000, 'second', locale)
  if (!window) {
    return (
      <section
        aria-label={title}
        className="min-w-0 overflow-hidden rounded-lg border border-border bg-card/50"
      >
        <header className="flex items-center gap-2 px-3 py-2.5">
          <Activity aria-hidden="true" className="size-4 text-muted-foreground" />
          <h4 className="text-sm font-medium">{title}</h4>
        </header>
        <p className="border-t border-border/50 px-3 py-6 text-center text-xs text-muted-foreground">
          {t(
            'automations.pipeline.timing.empty',
            'No visit or worker interval with both endpoints was recorded.'
          )}
        </p>
      </section>
    )
  }
  const span = window.end - window.start
  const offset = snapshot.at - window.start
  const scopeText = t(
    'automations.pipeline.timing.scope',
    'Intervals come from task, test and Dispatch timestamps. Missing endpoints stay out of this view.'
  )
  const playheadPct = 100 * pipelineTimingFraction(projection, snapshot.at)
  const activeVisits = snapshot.entries.filter(({ kind }) => kind === 'visit')
  const activeTests = snapshot.entries.filter(({ kind }) => kind === 'test')
  const activeWorkers = snapshot.entries.filter(({ kind }) => kind === 'worker')
  return (
    <section
      aria-label={title}
      className="@container min-w-0 overflow-hidden rounded-lg border border-border/60 bg-card/40"
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <Activity aria-hidden="true" className="size-3.5 text-muted-foreground" />
          <h4 className="text-sm font-medium">{title}</h4>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={scopeText}
                  className="inline-flex size-4 shrink-0 cursor-help items-center justify-center rounded-full text-muted-foreground/80 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
                >
                  <HelpCircle className="size-3" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={4}>
                {scopeText}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </div>
        <p className="font-mono text-xs tabular-nums text-muted-foreground">
          {t('automations.pipeline.timing.clock', 't + {{time}} of {{total}}', {
            time: duration(offset),
            total: duration(span)
          })}
        </p>
      </header>
      <div className="grid gap-3 border-t border-border/50 px-3 py-3">
        <label className="sr-only" htmlFor="pipeline-timing-scrub">
          {t('automations.pipeline.timing.scrubber', 'Scrub recorded run time')}
        </label>
        <div className="relative h-9">
          <input
            id="pipeline-timing-scrub"
            type="range"
            min={0}
            max={SCRUB_STEPS}
            step={1}
            value={position ?? SCRUB_STEPS}
            aria-valuetext={t('automations.pipeline.timing.value', '{{time}} into the run', {
              time: duration(offset)
            })}
            onChange={(event) => setPosition(Number(event.currentTarget.value))}
            className="peer absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0"
          />
          <div
            aria-hidden="true"
            className="relative h-9 overflow-visible rounded-md border border-border/60 bg-muted/40 peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
          >
            {projection.entries.map((entry) => {
              const left = (100 * (entry.interval.start - window.start)) / (span || 1)
              const width = (100 * (entry.interval.end - entry.interval.start)) / (span || 1)
              return (
                <span
                  key={entry.id}
                  className={cn(
                    'absolute rounded-full',
                    entry.kind === 'worker'
                      ? 'top-4 h-1.5 bg-chart-3/70'
                      : entry.kind === 'test'
                        ? 'top-6 h-1 bg-chart-4/85'
                        : 'top-2 h-1.5 bg-chart-1/45'
                  )}
                  style={{ left: `${left}%`, width: `${Math.max(width, 0.5)}%` }}
                />
              )
            })}
            <span
              className="pointer-events-none absolute -inset-y-0.5 w-0.5 -translate-x-px bg-chart-1"
              style={{ left: `${playheadPct}%` }}
            >
              <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full border-2 border-chart-1 bg-card shadow-xs" />
            </span>
          </div>
        </div>
        <div className="grid divide-y divide-border/50 border-t border-border/50 @md:grid-cols-3 @md:divide-x @md:divide-y-0">
          {[
            {
              key: 'visit',
              label: t('automations.pipeline.timing.visits', 'Visits'),
              dot: 'bg-chart-1',
              entries: activeVisits
            },
            {
              key: 'test',
              label: t('automations.pipeline.timing.tests', 'Tests'),
              dot: 'bg-chart-4',
              entries: activeTests
            },
            {
              key: 'worker',
              label: t('automations.pipeline.timing.workers', 'Workers'),
              dot: 'bg-chart-3',
              entries: activeWorkers
            }
          ].map((group) => (
            <div key={group.key} className="min-w-0 py-2 @md:px-3 @md:first:pl-0 @md:last:pr-0">
              <p className="flex items-baseline justify-between gap-2 text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn('size-1.5 shrink-0 rounded-full', group.dot)}
                  />
                  <span className="truncate">{group.label}</span>
                </span>
                <span className="font-mono tabular-nums">{group.entries.length}</span>
              </p>
              <ul className="mt-1 grid gap-0.5">
                {group.entries.length ? (
                  group.entries.map((entry) => (
                    <li key={entry.id} className="min-w-0">
                      <button
                        type="button"
                        className="w-full cursor-pointer truncate rounded-sm py-0.5 text-left text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-9"
                        onClick={() => onSelect?.(entry.visit.taskId)}
                      >
                        {kindLabel(t, entry, entry.visit.round)}
                      </button>
                    </li>
                  ))
                ) : (
                  <li className="py-0.5 text-xs text-muted-foreground">
                    {t('automations.pipeline.timing.none', 'None recorded')}
                  </li>
                )}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
