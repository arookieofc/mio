import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { AgentSessionHistoryResult } from '../../../../../shared/agent-session/agent-session-wire'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import type {
  PipelineGraph,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { formatAutomationDateTime } from '../automation-page-parts'
import type { RunTask } from './PipelineRunTrace'
import { pipelineWorkerInterval } from './pipeline-critical-path-model'
import {
  pipelineVisitFailureEvidence,
  pipelineVisitTimeSplit
} from './pipeline-visit-diagnostics-model'
import { PipelineFailureEvidenceTree, PipelineTimeSplitBar } from './PipelineVisitDiagnostics'
import { buildPipelineFindings } from './pipeline-findings-model'
import { PipelineFindingsPanel, pipelineFindingsWorkspace } from './PipelineFindingsPanel'

type Props = {
  task: RunTask
  visit?: PipelineVisit
  worker?: OrchestrationSessionWorker
  target: RuntimeClientTarget
  graph?: PipelineGraph
  pairingRevision?: number
}

function WorkerTiming({
  task,
  visit,
  worker,
  sessionId,
  target,
  pairingRevision
}: Pick<Props, 'task' | 'target' | 'pairingRevision'> & {
  visit: PipelineVisit
  worker: NonNullable<ReturnType<typeof pipelineWorkerInterval>>
  sessionId: string
}) {
  const t = useTranslate()
  const [journal, setJournal] = useState<readonly AgentJournalRenderItem[] | 'unavailable'>()
  useEffect(() => {
    const controller = new AbortController()
    void callRuntimeRpc<AgentSessionHistoryResult>(
      target,
      'agentSession.history',
      { sessionId, direction: 'tail', limit: 40 },
      {
        background: true,
        expectedEnvironmentPairingRevision: pairingRevision,
        signal: controller.signal
      }
    ).then(
      ({ ok, page }) => {
        if (!controller.signal.aborted) {
          setJournal(ok ? page.items : 'unavailable')
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setJournal('unavailable')
        }
      }
    )
    return () => controller.abort()
  }, [sessionId, target, pairingRevision])
  const split = pipelineVisitTimeSplit(
    task,
    visit,
    worker,
    Array.isArray(journal) ? journal : undefined
  )
  return (
    <>
      {split && <PipelineTimeSplitBar split={split} />}
      {(!journal || journal === 'unavailable') && (
        <p role="status" className="text-xs text-muted-foreground">
          {journal
            ? t('automations.pipeline.workerJournal.unavailable', 'Worker history is unavailable.')
            : t('automations.pipeline.workerJournal.loading', 'Loading worker activity…')}
        </p>
      )}
    </>
  )
}

export function PipelineVisitEvidence({
  task,
  visit,
  worker,
  target,
  graph,
  pairingRevision
}: Props) {
  const t = useTranslate()
  const occurredAt =
    visit?.routeEvidence?.at ??
    visit?.github?.observedAt ??
    visit?.test?.completedAt ??
    worker?.settledAt ??
    worker?.startedAt ??
    Date.parse(task.completed_at ?? task.created_at ?? '')
  const actor =
    visit?.routeEvidence?.by === 'mio' || visit?.test || visit?.github
      ? 'Mio'
      : visit?.routeEvidence?.by === 'coordinator'
        ? t('automations.pipeline.actor.coordinator', 'Coordinator')
        : undefined
  const test = visit?.test
  const split = visit && pipelineVisitTimeSplit(task, visit)
  const failure = visit && pipelineVisitFailureEvidence(task, visit)
  const workerWindow = worker && pipelineWorkerInterval(worker)
  const inFailureTree = failure?.signals.some(({ kind }) => kind === 'worker-report')
  const findings =
    visit && graph
      ? buildPipelineFindings({
          graph,
          visits: [visit],
          tasks: [task],
          workers: worker ? [worker] : []
        })
      : []
  return (
    <>
      <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
        {worker?.agent && <span>{worker.agent}</span>}
        {actor && (
          <span>{t('automations.pipeline.actor.routed', 'Routed by {{actor}}', { actor })}</span>
        )}
        {Number.isFinite(occurredAt) && <time>{formatAutomationDateTime(occurredAt, t)}</time>}
      </div>
      {test && (
        <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
          <span>
            {test.exitCode === null
              ? t('automations.pipeline.test.incomplete', 'Test did not finish')
              : t('automations.pipeline.test.exit', 'Exit code {{code}}', { code: test.exitCode })}
          </span>
          {test.headSha && (
            <code title={test.headSha} className="font-mono">
              {test.headSha.slice(0, 12)}
            </code>
          )}
        </div>
      )}
      {task.result && !inFailureTree && (
        <details className="mt-2 text-xs">
          <summary className="cursor-pointer text-muted-foreground focus-visible:outline-ring">
            {test
              ? t('automations.pipeline.test.output', 'Test output')
              : t('automations.pipeline.report', 'Task report')}
          </summary>
          <pre className="scrollbar-sleek mt-1 max-h-80 overflow-auto whitespace-pre-wrap wrap-break-word rounded-md bg-muted p-2 font-mono">
            {task.result}
          </pre>
        </details>
      )}
      {(split || failure) && (
        <div className="mt-2 grid divide-y divide-border/60 border-t border-border/60">
          {split && (
            <Collapsible>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="group flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1 text-left text-xs text-muted-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11"
                >
                  <ChevronRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
                  />
                  {t('automations.pipeline.split.details', 'Timing details')}
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div className="grid gap-1 px-2.5 pb-2.5">
                  {workerWindow && worker?.chatSessionId && visit ? (
                    <WorkerTiming
                      key={JSON.stringify([
                        target,
                        pairingRevision,
                        worker.dispatchId,
                        worker.chatSessionId
                      ])}
                      worker={workerWindow}
                      sessionId={worker.chatSessionId}
                      task={task}
                      visit={visit}
                      target={target}
                      pairingRevision={pairingRevision}
                    />
                  ) : (
                    <PipelineTimeSplitBar split={split} />
                  )}
                </div>
              </CollapsibleContent>
            </Collapsible>
          )}
          {failure && <PipelineFailureEvidenceTree evidence={failure} />}
        </div>
      )}
      {findings.length > 0 && (
        <PipelineFindingsPanel
          className="mt-2 border-0 bg-transparent"
          findings={findings}
          workspace={pipelineFindingsWorkspace(graph?.runtimeTarget, target)}
        />
      )}
    </>
  )
}
