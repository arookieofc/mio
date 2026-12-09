import { GitPullRequest, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  sessionWorkerNeverStarted,
  type OrchestrationSessionWorker
} from '../../../../../shared/orchestration-session-workers'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { openOrchestrationWorker } from '@/lib/open-orchestration-worker'
import { formatAutomationDateTime } from '../automation-page-parts'
import type {
  PipelineHandoffSwimlanes as Swimlanes,
  PipelineSwimlaneBlock,
  PipelineSwimlaneGate,
  PipelineSwimlaneHandoff,
  PipelineSwimlaneStatus
} from './pipeline-handoff-swimlanes-model'
import { pipelineSwimlaneCompactStatusLabel } from './pipeline-swimlane-status-label'

function openableWorker(block: PipelineSwimlaneBlock): OrchestrationSessionWorker | undefined {
  const worker = block.worker
  return worker && !sessionWorkerNeverStarted(worker) ? worker : undefined
}

const STATUS_BADGE: Record<PipelineSwimlaneStatus, string> = {
  pending: 'text-muted-foreground',
  ready: 'text-foreground',
  working: 'text-foreground',
  held: 'text-muted-foreground',
  'approved-waiting': 'text-muted-foreground',
  rejected: 'border-destructive/40 text-destructive',
  completed: 'text-muted-foreground',
  failed: 'border-destructive/40 text-destructive'
}

const PILL =
  'inline-flex h-6 max-w-56 min-w-0 items-center gap-1.5 rounded-full border px-2 text-[11px] transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none'
const PILL_ACTIVE = 'border-foreground/25 bg-background font-medium text-foreground shadow-xs'
const PILL_IDLE =
  'border-border/60 bg-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground'

function GateIcon({ kind, className }: { kind: PipelineSwimlaneGate['kind']; className?: string }) {
  return kind === 'github' ? (
    <GitPullRequest className={cn('size-3 shrink-0', className)} />
  ) : (
    <ShieldCheck className={cn('size-3 shrink-0', className)} />
  )
}

export function PipelineHandoffSwimlanesList({
  model,
  activeBlock,
  selectedGate,
  relatedHandoffs,
  onSelectBlock,
  onSelectGate,
  target
}: {
  model: Swimlanes
  activeBlock?: PipelineSwimlaneBlock
  selectedGate?: PipelineSwimlaneGate
  relatedHandoffs: PipelineSwimlaneHandoff[]
  onSelectBlock: (block: PipelineSwimlaneBlock) => void
  onSelectGate: (gate: PipelineSwimlaneGate) => void
  target: RuntimeClientTarget
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const worker = activeBlock && openableWorker(activeBlock)
  const gate = selectedGate ?? activeBlock?.gate
  const hold = activeBlock?.hold
  return (
    <div className="min-w-0">
      <ol
        className="flex flex-wrap gap-1.5 border-b border-border/60 bg-muted/20 px-3 py-2"
        aria-label={t('automations.pipeline.swimlanes.list', 'Visits and gates')}
      >
        {model.blocks.map((block) => {
          const active = block.id === activeBlock?.id
          return (
            <li key={block.id}>
              <button
                type="button"
                className={cn(PILL, active ? PILL_ACTIVE : PILL_IDLE)}
                aria-pressed={active}
                onClick={() => onSelectBlock(block)}
              >
                <span
                  className={cn(
                    'size-1.5 shrink-0 rounded-full',
                    block.status === 'failed' || block.status === 'rejected'
                      ? 'bg-destructive'
                      : block.status === 'working' || block.status === 'ready'
                        ? 'bg-foreground'
                        : 'bg-muted-foreground/60'
                  )}
                />
                <span className="truncate">{block.nodeName}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {t('automations.pipeline.swimlanes.roundShort', 'R{{round}}', {
                    round: block.round
                  })}
                </span>
                {block.gate && (
                  <GateIcon kind={block.gate.kind} className="text-muted-foreground" />
                )}
              </button>
            </li>
          )
        })}
        {model.gates
          .filter((item) => item.kind !== 'github')
          .map((item) => {
            const active = item.id === selectedGate?.id
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={cn(PILL, active ? PILL_ACTIVE : PILL_IDLE)}
                  aria-pressed={active}
                  onClick={() => onSelectGate(item)}
                >
                  <GateIcon kind={item.kind} />
                  <span className="truncate">
                    {model.blocks.find((block) => block.id === item.blockId)?.nodeName ??
                      item.blockId}
                    {' · '}
                    {item.state === 'pending'
                      ? t('automations.pipeline.swimlanes.gate.pending', 'Awaiting decision')
                      : item.state === 'approved'
                        ? t('automations.pipeline.swimlanes.gate.approved', 'Approved')
                        : t('automations.pipeline.swimlanes.gate.rejected', 'Rejected')}
                  </span>
                </button>
              </li>
            )
          })}
      </ol>
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 bg-card px-4 py-3 text-xs"
        aria-live="polite"
      >
        {activeBlock ? (
          <>
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-foreground">{activeBlock.nodeName}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {t('automations.pipeline.round', 'Round {{round}}', { round: activeBlock.round })}
              </span>
              <span
                className={cn(
                  'inline-flex h-4 shrink-0 items-center rounded-full border border-border/60 px-1.5 text-[10px] font-medium whitespace-nowrap',
                  STATUS_BADGE[activeBlock.status]
                )}
              >
                {pipelineSwimlaneCompactStatusLabel(t, activeBlock)}
              </span>
            </span>
            <span className="min-w-0 flex-1 basis-56 truncate text-muted-foreground">
              {hold ??
                (gate
                  ? gate.state === 'pending'
                    ? t('automations.pipeline.swimlanes.gate.pending', 'Awaiting decision')
                    : gate.state === 'approved'
                      ? t('automations.pipeline.swimlanes.gate.approved', 'Approved')
                      : t('automations.pipeline.swimlanes.gate.rejected', 'Rejected')
                  : activeBlock.worker
                    ? t('automations.pipeline.swimlanes.worker', 'Worker: {{state}}', {
                        state: activeBlock.worker.state
                      })
                    : t('automations.pipeline.swimlanes.noWorker', 'No worker run recorded.'))}
            </span>
            {activeBlock.startedAt !== undefined && (
              <time className="shrink-0 text-muted-foreground tabular-nums">
                {formatAutomationDateTime(activeBlock.startedAt, t, locale)}
              </time>
            )}
            {relatedHandoffs.length > 0 && (
              <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                {t('automations.pipeline.swimlanes.handoffs', '{{count}} handoffs', {
                  count: relatedHandoffs.length
                })}
              </span>
            )}
            {worker && (
              <Button
                size="xs"
                variant="outline"
                className="ml-auto shrink-0"
                onClick={() => openOrchestrationWorker(worker, target)}
              >
                {t('automations.pipeline.openWorker', 'Open worker')}
              </Button>
            )}
          </>
        ) : (
          <span className="text-muted-foreground">
            {t(
              'automations.pipeline.swimlanes.hint',
              'Select a visit or gate to see its handoffs and worker state.'
            )}
          </span>
        )}
      </div>
    </div>
  )
}
