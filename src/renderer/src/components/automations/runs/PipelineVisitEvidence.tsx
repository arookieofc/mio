import { useTranslate } from '@/i18n/use-translate'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import { formatAutomationDateTime } from '../automation-page-parts'
import type { RunTask } from './PipelineRunTrace'

export function PipelineVisitEvidence({
  task,
  visit,
  worker
}: {
  task: RunTask
  visit?: PipelineVisit
  worker?: OrchestrationSessionWorker
}) {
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
      {task.result && (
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
    </>
  )
}
