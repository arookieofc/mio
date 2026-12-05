import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import {
  isMioSessionId,
  formatMioSessionAddress
} from '../../../../../shared/agent-session/identity/mio-session-address'
import { pendingPipelineDecision } from '../../../../../shared/automations/pipeline-run-summary'
import {
  pipelineWorkerCanRetry,
  pipelineWorkerFailureStops,
  type PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { useNativeChatPinnedWorkerApprovals } from '@/components/native-chat/worker-approvals/native-chat-worker-approval-feed'
import type { OrchestrationWorkerApprovalEntry } from '../../../../../shared/orchestration/orchestration-crew'
import { formatAutomationRelativeTime } from '../automation-page-parts'
import type { PipelineRunTasks, RunTask } from './PipelineRunTrace'

function currentState(
  t: Translate,
  task: RunTask,
  visit: PipelineVisit,
  worker?: OrchestrationSessionWorker,
  approval?: OrchestrationWorkerApprovalEntry
) {
  if (visit.hold) {
    const decision = pendingPipelineDecision(visit)
    const status =
      decision === 'review'
        ? t('automations.pipeline.current.review', 'Waiting for merge review')
        : decision === 'ready-pr'
          ? t('automations.pipeline.queue.readyPr', 'Mark the pull request ready')
          : decision === 'input'
            ? t('automations.pipeline.current.input', 'Waiting for your input')
            : visit.awaitingGitHubChecks
              ? t('automations.pipeline.current.ci', 'Waiting for CI')
              : t('automations.pipeline.current.waiting', 'Waiting to continue')
    return { status, detail: visit.hold, at: visit.routeEvidence?.at ?? visit.github?.observedAt }
  }
  if (approval) {
    return {
      status: t('automations.pipeline.current.approval', 'Approval requested'),
      detail: approval.approval.summary.title,
      at: Date.parse(approval.askedAt ?? approval.at)
    }
  }
  if (task.status === 'ready') {
    return visit.testStartedAt
      ? {
          status: t('automations.pipeline.current.testing', 'Running tests'),
          at: visit.testStartedAt
        }
      : {
          status: t('automations.pipeline.ready', 'Ready to start'),
          at: Date.parse(task.created_at ?? '')
        }
  }
  if (task.status === 'failed') {
    return {
      status: t('automations.pipeline.current.retry', 'Waiting to retry'),
      at: Date.parse(task.completed_at ?? '')
    }
  }
  if (task.status === 'completed') {
    return {
      status: t('automations.pipeline.routing', 'Awaiting route'),
      at: Date.parse(task.completed_at ?? '')
    }
  }
  if (worker?.liveness === 'unverifiable') {
    return { status: t('automations.pipeline.current.unverifiable', 'Worker status unavailable') }
  }
  if (worker?.liveness === 'exited') {
    return { status: t('automations.pipeline.current.exited', 'Worker exited') }
  }
  if (worker?.pendingQuestion) {
    return {
      status: t('automations.pipeline.current.coordinatorReply', 'Waiting for the coordinator')
    }
  }
  if (worker?.backgroundWait) {
    return {
      status: t('automations.pipeline.current.background', 'Waiting for background commands'),
      at: worker.backgroundWait.since
    }
  }
  if (task.status === 'blocked' || worker?.activity === 'blocked') {
    return { status: t('automations.pipeline.blocked', 'Blocked'), detail: worker?.progressNote }
  }
  if (worker?.activity === 'waiting' || worker?.activity === 'done') {
    return {
      status: t('automations.pipeline.current.report', 'Waiting for the worker report'),
      detail: worker.progressNote
    }
  }
  return {
    status:
      worker?.activity === 'working'
        ? t('automations.pipeline.current.working', 'Worker running')
        : t('automations.pipeline.dispatched', 'Worker dispatched'),
    detail: worker?.progressNote,
    at: worker?.startedAt
  }
}

export function PipelineCurrentWork({
  snapshot,
  workers,
  target,
  session,
  now
}: {
  snapshot: PipelineRunTasks
  workers: readonly OrchestrationSessionWorker[] | undefined
  target: RuntimeClientTarget
  session: string | null
  now?: number
}) {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const approvals = useNativeChatPinnedWorkerApprovals(
    target,
    snapshot.pipeline && session && isMioSessionId(session)
      ? formatMioSessionAddress(session)
      : null
  )
  const pipeline = snapshot.pipeline
  if (!pipeline || pipeline.stopped) {
    return null
  }
  const tasks = new Map(snapshot.tasks.map((task) => [task.id, task]))
  if (
    pipeline.visits.some(
      (visit) =>
        tasks.get(visit.taskId)?.status === 'failed' && pipelineWorkerFailureStops(pipeline, visit)
    )
  ) {
    return null
  }
  const nodes = new Map(pipeline.graph.nodes.map((node) => [node.id, node]))
  const active = pipeline.visits.flatMap((visit) => {
    const task = tasks.get(visit.taskId)
    const outgoing = pipeline.graph.edges.filter((edge) => edge.from === visit.nodeId)
    if (
      !task ||
      visit.next ||
      visit.rejected ||
      !(
        visit.hold ||
        task.status === 'ready' ||
        task.status === 'dispatched' ||
        task.status === 'blocked' ||
        (task.status === 'completed' && outgoing.length) ||
        (task.status === 'failed' && pipelineWorkerCanRetry(pipeline, visit))
      )
    ) {
      return []
    }
    const worker = workers?.find(
      (entry) =>
        entry.taskId === visit.taskId &&
        (!task.dispatch_id || entry.dispatchId === task.dispatch_id)
    )
    const approval = approvals.find(
      ({ approval }) =>
        approval.state === 'open' &&
        approval.worker.taskId === visit.taskId &&
        (!task.dispatch_id || approval.worker.dispatchId === task.dispatch_id)
    )
    const next = task.status === 'failed' ? [visit.nodeId] : outgoing.map(({ to }) => to)
    return [
      {
        visit,
        worker,
        next: next.map((id) => nodes.get(id)?.name ?? id),
        info: currentState(t, task, visit, worker, approval)
      }
    ]
  })
  if (!active.length) {
    return null
  }
  return (
    <div className="rounded-md border bg-card px-3 py-2.5 text-card-foreground">
      <h4 className="text-sm font-semibold">
        {t('automations.pipeline.current.title', 'Current work')}
      </h4>
      <ul className="divide-y pt-1">
        {active.map(({ visit, worker, next, info }) => (
          <li key={visit.taskId} className="grid gap-1 py-2">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-medium">{nodes.get(visit.nodeId)?.name ?? visit.nodeId}</span>
              <span className="text-muted-foreground">{info.status}</span>
              {worker?.agent && (
                <span className="text-xs text-muted-foreground">{worker.agent}</span>
              )}
              {now !== undefined && typeof info.at === 'number' && Number.isFinite(info.at) && (
                <time
                  dateTime={new Date(info.at).toISOString()}
                  className="text-xs text-muted-foreground"
                >
                  {formatAutomationRelativeTime(info.at, now, t, intlLocale)}
                </time>
              )}
            </div>
            {info.detail && (
              <p className="wrap-break-word text-xs text-muted-foreground">{info.detail}</p>
            )}
            {next.length > 0 && (
              <p className="wrap-break-word text-xs text-muted-foreground">
                {t('automations.pipeline.current.next', 'Possible next steps · {{nodes}}', {
                  nodes: next.join(', ')
                })}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
