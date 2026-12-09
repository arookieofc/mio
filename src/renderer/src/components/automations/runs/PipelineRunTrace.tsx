import { PipelineWorkerDebugControl } from './PipelineWorkerDebugControl'
import { PipelineShellFiles } from './PipelineShellFiles'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openOrchestrationWorker } from '@/lib/open-orchestration-worker'
import {
  sessionWorkerNeverStarted,
  type OrchestrationSessionWorker
} from '../../../../../shared/orchestration-session-workers'
import {
  pipelineWorkerFailureStops,
  type PipelineExecution,
  type PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import { didAutomationPrecheckPass } from '../../../../../shared/automations/launch/automation-precheck'
import {
  formatPipelineNodeExecution,
  resolvePipelineNodes
} from '../../../../../shared/automations/pipeline-node-execution'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { pendingPipelineDecision } from '../../../../../shared/automations/pipeline-run-summary'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { GitHubWorkflowRunEvidence, githubWorkflowEvidenceLabel } from './GitHubWorkflowRunEvidence'
import type { PipelineMapDetail } from '../PipelineTopology'
import { PipelineVisitEvidence } from './PipelineVisitEvidence'
import { pipelineCommitsByTask } from '../../../../../shared/automations/pipeline-commit-evidence'
import { PipelineWorkerJournal } from './PipelineWorkerJournal'
import { PipelineRunLoopChips } from './PipelineRunLoopChips'
import {
  PipelineRunTraceCanvas,
  PipelineRunTraceViewSwitch,
  type PipelineTraceViewMode
} from './PipelineRunTraceViews'

export type RunTask = {
  id: string
  task_title: string | null
  status: string
  deps: string
  result?: string | null
  dispatch_id?: string
  created_at?: string
  completed_at?: string | null
}
export type PipelineRunTasks = {
  tasks: RunTask[]
  pipeline?: PipelineExecution
  objective?: string
}

export function PipelineRunTrace({
  tasks,
  pipeline,
  workers,
  target,
  pairingRevision
}: PipelineRunTasks & {
  workers: readonly OrchestrationSessionWorker[] | undefined
  target: RuntimeClientTarget
  pairingRevision?: number
}) {
  const t = useTranslate()
  const [view, setView] = useState<PipelineTraceViewMode>('topology')
  const [selected, setSelected] = useState<string>()
  const [selectedRoundTask, setSelectedRoundTask] = useState<string>()
  const [selectedVisit, setSelectedVisit] = useState<string>()
  const clearSelection = () => {
    setSelected(undefined)
    setSelectedRoundTask(undefined)
    setSelectedVisit(undefined)
  }
  const byId = new Map(tasks.map((task) => [task.id, task]))
  const commitEvidence = pipeline && pipelineCommitsByTask(pipeline)
  const graph = pipeline?.graph
  const resolved = pipeline?.resolvedNodes ?? (graph && resolvePipelineNodes(graph))
  const workerForTask = (task: RunTask) =>
    workers?.find((worker) =>
      task.dispatch_id ? worker.dispatchId === task.dispatch_id : worker.taskId === task.id
    )
  const visits = pipeline?.visits ?? []
  const stopped =
    pipeline &&
    (pipeline.stopped ||
      visits.some(
        (visit) =>
          byId.get(visit.taskId)?.status === 'failed' && pipelineWorkerFailureStops(pipeline, visit)
      ))
  const statusLabels: Record<string, string> = {
    pending: t('automations.pipeline.pending', 'Waiting for dependencies'),
    ready: t('automations.pipeline.ready', 'Ready to start'),
    dispatched: t('automations.pipeline.dispatched', 'Worker dispatched'),
    blocked: t('automations.pipeline.blocked', 'Blocked'),
    completed: t('bots.activity.completed', 'Completed'),
    failed: t('auto.components.automations.automationPageParts.runStatusDispatchFailed', 'Failed')
  }
  const visitStatus = (task: RunTask, visit?: PipelineVisit) => {
    if (visit?.rejected) {
      return t('automations.pipeline.limitReached', 'Route stopped at visit limit')
    }
    if (visit?.test) {
      return didAutomationPrecheckPass(visit.test)
        ? t('automations.pipeline.test.passed', 'Tests passed')
        : t('automations.pipeline.test.failed', 'Tests failed')
    }
    if (visit?.github && !visit.hold) {
      return githubWorkflowEvidenceLabel(t, visit.github)
    }
    if (stopped && task.status === 'ready') {
      return t('automations.pipeline.notStarted', 'Stopped before dispatch')
    }
    if (!stopped && visit?.hold) {
      return pendingPipelineDecision(visit)
        ? t('automations.pipeline.held', 'Waiting for input · {{reason}}', {
            reason: visit.hold
          })
        : visit.hold
    }
    if (
      !stopped &&
      visit &&
      task.status === 'completed' &&
      !visit.next &&
      graph?.edges.some((edge) => edge.from === visit.nodeId)
    ) {
      return t('automations.pipeline.routing', 'Awaiting route')
    }
    return statusLabels[task.status] ?? task.status
  }
  const nodeName = (id: string) => graph?.nodes.find((node) => node.id === id)?.name ?? id
  const roundLabel = (round: number) =>
    t('automations.pipeline.round', 'Round {{round}}', { round })
  const detail = new Map<string, PipelineMapDetail>()
  const active = new Set<string>()
  const activeDetail = new Map<string, PipelineMapDetail>()
  for (const visit of visits) {
    const task = byId.get(visit.taskId)
    if (!task) {
      continue
    }
    const text = `${roundLabel(visit.round)} · ${visitStatus(task, visit)}`
    const worker = workerForTask(task)
    const configured = resolved?.[visit.nodeId]?.agent
    const pinned = graph?.nodes.find((node) => node.id === visit.nodeId)?.workerLaunch?.agent
    const pending = task.status === 'ready' || task.status === 'pending'
    const agent = isTuiAgent(worker?.agent)
      ? worker.agent
      : (pinned ??
        (pending ? (configured ?? visit.execution?.agent) : (visit.execution?.agent ?? configured)))
    const summary = { caption: text, agent }
    detail.set(visit.nodeId, summary)
    if (task.status === 'dispatched' || (!stopped && task.status === 'ready')) {
      active.add(visit.nodeId)
      activeDetail.set(visit.nodeId, summary)
    }
  }
  const trace: { task: RunTask; visit?: PipelineVisit }[] = pipeline
    ? visits.flatMap((visit) => {
        const task = byId.get(visit.taskId)
        const matchesRound = !selectedRoundTask || visit.taskId === selectedRoundTask
        const matchesVisit = !selectedVisit || visit.taskId === selectedVisit
        const matchesNode = !selected || visit.nodeId === selected
        return task && matchesRound && matchesVisit && matchesNode ? [{ task, visit }] : []
      })
    : tasks.map((task) => ({ task }))
  return (
    <>
      {pipeline && graph && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              {t('automations.pipeline.visits', '{{count}} of {{limit}} visits', {
                count: visits.length,
                limit: graph.maxSteps
              })}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {(selected || selectedRoundTask || selectedVisit) && (
                <Button size="sm" variant="ghost" onClick={clearSelection}>
                  {t('automations.pipeline.showAll', 'Show all visits')}
                </Button>
              )}
              {visits.length > 0 && (
                <PipelineRunTraceViewSwitch
                  view={view}
                  onViewChange={(next) => {
                    clearSelection()
                    setView(next)
                  }}
                />
              )}
            </div>
          </div>
          <PipelineRunLoopChips
            graph={graph}
            visits={visits}
            tasks={tasks}
            selectedNodeId={selected}
            selectedRoundTask={selectedRoundTask}
            nodeName={nodeName}
            roundLabel={roundLabel}
            onSelectLoop={(nodeId) => {
              setSelectedRoundTask(undefined)
              setSelectedVisit(undefined)
              setSelected(nodeId)
            }}
            onSelectRound={(nodeId, taskId) => {
              setSelectedVisit(undefined)
              setSelected(nodeId)
              setSelectedRoundTask(taskId === selectedRoundTask ? undefined : taskId)
            }}
          />
          <PipelineRunTraceCanvas
            view={view}
            graph={graph}
            pipeline={pipeline}
            visits={visits}
            tasks={tasks}
            workers={workers}
            target={target}
            resolved={resolved}
            detail={detail}
            activeDetail={activeDetail}
            active={active}
            stopped={stopped}
            selectedNodeId={selected}
            selectedVisitId={selectedVisit}
            onSelectNode={(id) => {
              setSelectedRoundTask(undefined)
              setSelectedVisit(undefined)
              setSelected(id === selected ? undefined : id)
            }}
            onSelectRound={(taskId, nodeId) => {
              setSelectedVisit(undefined)
              setSelected(nodeId)
              setSelectedRoundTask(taskId)
            }}
            onSelectVisit={(id) => {
              if (id === selectedVisit) {
                clearSelection()
                return
              }
              setSelectedRoundTask(undefined)
              setSelectedVisit(id)
              setSelected(visits.find((visit) => visit.taskId === id)?.nodeId)
            }}
          />
          {selected && (
            <div className="grid gap-1 text-xs text-muted-foreground">
              {pipeline.resolvedNodes?.[selected] && (
                <p className="break-words">
                  {t('automations.pipeline.executionConfig', 'Worker: {{config}}', {
                    config: formatPipelineNodeExecution(pipeline.resolvedNodes[selected])
                  })}
                </p>
              )}
              <ul>
                {graph.edges
                  .filter((edge) => edge.from === selected)
                  .map((edge) => (
                    <li key={edge.to} className="break-words">
                      {nodeName(edge.from)} → {nodeName(edge.to)} ·{' '}
                      {edge.when ?? t('automations.pipeline.always', 'Always')}
                    </li>
                  ))}
              </ul>
            </div>
          )}
          {pipeline.stopped && (
            <p role="alert" className="text-sm text-destructive">
              {pipeline.stopped}
            </p>
          )}
          <h4 className="text-sm font-medium">
            {t('automations.pipeline.trace', 'Execution history')}
            {selected && ` · ${nodeName(selected)}`}
          </h4>
        </>
      )}
      <ol className="grid gap-2">
        {trace.map(({ task, visit }) => {
          const worker = workerForTask(task)
          const openable = worker
            ? !sessionWorkerNeverStarted(worker) && worker
            : task.dispatch_id && {
                dispatchId: task.dispatch_id,
                title: task.task_title ?? task.id,
                worktreeId: null,
                chatSessionId: null
              }
          const parents: string[] = visit?.parents ?? JSON.parse(task.deps)
          return (
            <li key={task.id} className="flex flex-wrap items-center gap-3 rounded-md border p-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-medium">
                  {visit
                    ? `${nodeName(visit.nodeId)} · ${roundLabel(visit.round)}`
                    : (task.task_title ?? task.id)}
                </p>
                <p className="break-words text-xs text-muted-foreground">
                  {visitStatus(task, visit)}
                  {visit?.execution ? ` · ${formatPipelineNodeExecution(visit.execution)}` : ''}
                </p>
                <PipelineVisitEvidence
                  task={task}
                  visit={visit}
                  worker={worker}
                  target={target}
                  graph={graph}
                  pairingRevision={pairingRevision}
                />
                {visit?.test?.shellFiles && (
                  <PipelineShellFiles
                    evidence={visit.test.shellFiles}
                    commitSha={commitEvidence?.get(task.id)?.sha}
                  />
                )}
                {worker?.host === 'local' && worker.chatSessionId && (
                  <PipelineWorkerDebugControl worker={worker} target={target} />
                )}
                {worker?.host === 'local' && worker.chatSessionId && (
                  <PipelineWorkerJournal
                    key={worker.dispatchId}
                    target={target}
                    sessionId={worker.chatSessionId}
                    pairingRevision={pairingRevision}
                    commitEvidence={commitEvidence?.get(task.id)}
                    startedAt={worker.startedAt}
                    settledAt={worker.settledAt}
                  />
                )}
                {!!parents.length && (
                  <p className="break-words text-xs text-muted-foreground">
                    {t('automations.pipeline.from', 'From {{nodes}}', {
                      nodes: parents.map((id) => byId.get(id)?.task_title ?? id).join(', ')
                    })}
                  </p>
                )}
                {visit?.github &&
                  (visit.github.kind !== 'merge' || visit.github.state !== 'pending') && (
                    <div className="mt-2">
                      <GitHubWorkflowRunEvidence evidence={visit.github} />
                    </div>
                  )}
                {visit?.next && (
                  <p className="break-words text-xs text-muted-foreground">
                    {visit.routeEvidence?.reason === 'worker-failed'
                      ? t(
                          'automations.pipeline.retryScheduled',
                          'Mio scheduled another worker attempt'
                        )
                      : visit.next.length
                        ? `→ ${visit.next.map(nodeName).join(', ')}`
                        : t('automations.pipeline.branchEnded', 'Branch ended')}
                  </p>
                )}
              </div>
              {openable && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openOrchestrationWorker(openable, target)}
                >
                  {t('automations.pipeline.openWorker', 'Open worker')}
                </Button>
              )}
            </li>
          )
        })}
      </ol>
    </>
  )
}
