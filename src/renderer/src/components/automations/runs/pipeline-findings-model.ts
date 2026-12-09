import type {
  PipelineGraph,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import { didAutomationPrecheckPass } from '../../../../../shared/automations/launch/automation-precheck'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import {
  isWindowsAbsolutePathLike,
  relativePathInsideRoot
} from '../../../../../shared/file-access/cross-platform-path'
import {
  bounded,
  PIPELINE_FINDING_PAYLOAD_MAX,
  recordedRiskFinding
} from './pipeline-finding-evidence'
import type {
  PipelineFinding,
  PipelineFindingKind,
  PipelineFindingLocation,
  PipelineFindingRisk,
  PipelineFindingSeverity,
  PipelineFindingSource
} from './pipeline-finding-types'
import type { RunTask } from './PipelineRunTrace'
import { pipelineTaskInterval } from './pipeline-critical-path-model'

export type {
  PipelineFinding,
  PipelineFindingKind,
  PipelineFindingLocation,
  PipelineFindingRisk,
  PipelineFindingSeverity,
  PipelineFindingSource
}

export { PIPELINE_FINDING_PAYLOAD_MAX }
const SEVERITY_RANK: Record<PipelineFindingSeverity, number> = {
  error: 0,
  warning: 1,
  info: 2
}
const LOCATION_PATTERN =
  /(?:^|[\s('"`[])((?:[A-Za-z]:[\\/]|\.{1,2}\/)?(?:[\w.@+-]+[\\/])*[\w.@+-]+\.[A-Za-z][\w.+-]*):(\d+)(?::\d+)?(?=$|[\s)'"`,;:])/g

/** Only evidence text with a concrete `path:line`; URLs and bare command names never match. */
export function pipelineFindingLocation(text: string): PipelineFindingLocation | undefined {
  for (const match of text.matchAll(LOCATION_PATTERN)) {
    const path = match[1].replace(/\\/g, '/')
    const line = Number.parseInt(match[2], 10)
    if (
      line > 0 &&
      !path.includes('://') &&
      !path.startsWith('//') &&
      !path.split('/').includes('..')
    ) {
      return { path: match[1], line }
    }
  }
  return undefined
}

/** A path inside the run's workspace root, or null so the row stays read-only. */
export function pipelineFindingWorkspacePath(
  location: PipelineFindingLocation,
  root: string | undefined
): string | null {
  if (!root) {
    return null
  }
  if (isWindowsAbsolutePathLike(location.path) || location.path.startsWith('/')) {
    return relativePathInsideRoot(root, location.path) ? location.path : null
  }
  const relative = location.path.replace(/\\/g, '/').replace(/^\.\//, '')
  return relative && !relative.startsWith('../') && relative !== '..' ? relative : null
}

function taskTimestamp(task?: RunTask): number | undefined {
  return pipelineTaskInterval(task)?.end
}

/** Every task the run launched, so a failed worker report is still a finding without a visit row. */
function taskSource(
  task: RunTask,
  visit: PipelineVisit | undefined,
  graph: Pick<PipelineGraph, 'nodes'>,
  workers: readonly OrchestrationSessionWorker[]
): PipelineFindingSource {
  const nodeId = visit?.nodeId ?? ''
  const worker = visit ? workerFor(visit, task, workers) : undefined
  const nodeName = nodeId
    ? (graph.nodes.find((node) => node.id === nodeId)?.name ?? nodeId)
    : (task.task_title ?? task.id)
  return {
    taskId: task.id,
    nodeId,
    nodeName,
    agent: worker?.agent
  }
}

function workerFor(
  visit: PipelineVisit,
  task: RunTask | undefined,
  workers: readonly OrchestrationSessionWorker[]
): OrchestrationSessionWorker | undefined {
  return workers.find((worker) =>
    task?.dispatch_id ? worker.dispatchId === task.dispatch_id : worker.taskId === visit.taskId
  )
}

function testFailure(
  visit: PipelineVisit,
  source: PipelineFindingSource,
  at: number | undefined
): PipelineFinding | undefined {
  const test = visit.test
  if (!test || didAutomationPrecheckPass(test)) {
    return undefined
  }
  const payload = bounded([test.error, test.stderr, test.stdout].filter(Boolean).join('\n'))
  return {
    id: `${visit.taskId}:test-failed`,
    kind: 'test-failed',
    severity: 'error',
    ...payload,
    at: test.completedAt ?? at,
    exitCode: test.exitCode,
    timedOut: test.timedOut,
    location: pipelineFindingLocation(payload.detail) ?? pipelineFindingLocation(test.command),
    source
  }
}

function githubFindings(visit: PipelineVisit, source: PipelineFindingSource): PipelineFinding[] {
  const github = visit.github
  if (!github) {
    return []
  }
  const base = {
    at: github.observedAt,
    source,
    truncated: false
  }
  if (github.kind === 'checks' && github.state === 'failed') {
    const failed = github.checks.filter((check) => check.state === 'failed')
    if (!failed.length) {
      return [
        {
          ...base,
          id: `${visit.taskId}:github-checks`,
          kind: 'github-check',
          severity: 'error',
          detail: github.url,
          url: github.url
        }
      ]
    }
    return failed.map((check) => ({
      ...base,
      id: `${visit.taskId}:github-check:${check.name}`,
      kind: 'github-check' as const,
      severity: 'error' as const,
      detail: check.url ?? github.url,
      url: check.url ?? github.url,
      checkName: check.name
    }))
  }
  if (github.kind === 'merge' && github.state === 'changed') {
    return [
      {
        ...base,
        id: `${visit.taskId}:github-changed`,
        kind: 'github-changed',
        severity: 'warning',
        detail: github.url,
        url: github.url
      }
    ]
  }
  return []
}

function workerReport(
  taskId: string,
  result: string,
  source: PipelineFindingSource
): PipelineFinding {
  return {
    id: `${taskId}:worker-report`,
    kind: 'worker-report',
    severity: 'warning',
    ...bounded(result),
    location: pipelineFindingLocation(result),
    source
  }
}

/** Structured findings a run actually recorded; no estimates or inferred defects. */
export function buildPipelineFindings({
  graph,
  visits,
  tasks,
  workers = []
}: {
  graph: Pick<PipelineGraph, 'nodes'>
  visits: readonly PipelineVisit[]
  tasks: readonly RunTask[]
  workers?: readonly OrchestrationSessionWorker[]
}): PipelineFinding[] {
  const tasksById = new Map(tasks.map((task) => [task.id, task]))
  const nodeNames = new Map(graph.nodes.map((node) => [node.id, node.name ?? node.id]))
  const visited = new Set(visits.map((visit) => visit.taskId))
  const findings: PipelineFinding[] = []
  for (const visit of visits) {
    const task = tasksById.get(visit.taskId)
    const worker = workerFor(visit, task, workers)
    const source = {
      taskId: visit.taskId,
      nodeId: visit.nodeId,
      nodeName: nodeNames.get(visit.nodeId) ?? visit.nodeId,
      agent: worker?.agent
    }
    const at =
      taskTimestamp(task) ??
      visit.test?.completedAt ??
      visit.github?.observedAt ??
      visit.routeEvidence?.at
    const failed = testFailure(visit, source, at)
    if (failed) {
      findings.push(failed)
    }
    findings.push(...githubFindings(visit, source))
    const risk = recordedRiskFinding(visit, source, at)
    if (risk) {
      findings.push(risk)
    }
    if (visit.rejected?.length) {
      findings.push({
        id: `${visit.taskId}:visit-limit`,
        kind: 'visit-limit',
        severity: 'warning',
        ...bounded(visit.rejected.join('\n')),
        at,
        source
      })
    }
    if (visit.hold && !visit.next && !visit.rejected) {
      findings.push({
        id: `${visit.taskId}:hold`,
        kind: 'hold',
        severity: 'info',
        ...bounded(visit.hold),
        at,
        source
      })
    }
    if (
      !task?.result?.trim() ||
      (task.status !== 'failed' && visit.routeEvidence?.reason !== 'worker-failed')
    ) {
      continue
    }
    findings.push({
      ...workerReport(visit.taskId, task.result, source),
      at: taskTimestamp(task)
    })
  }
  for (const orphan of tasks) {
    const result = orphan.result?.trim()
    if (visited.has(orphan.id) || !result || orphan.status !== 'failed') {
      continue
    }
    findings.push({
      ...workerReport(orphan.id, result, taskSource(orphan, undefined, graph, workers))
    })
  }
  return findings
    .sort(
      (left, right) =>
        SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity] ||
        (right.at ?? 0) - (left.at ?? 0) ||
        left.id.localeCompare(right.id)
    )
    .filter(
      (finding, index, sorted) => sorted.findIndex((item) => item.id === finding.id) === index
    )
}

export function filterPipelineFindings(
  findings: readonly PipelineFinding[],
  severity: PipelineFindingSeverity | 'all'
): PipelineFinding[] {
  return severity === 'all'
    ? [...findings]
    : findings.filter((finding) => finding.severity === severity)
}

export function pipelineFindingCounts(findings: readonly PipelineFinding[]) {
  return {
    all: findings.length,
    error: findings.filter((finding) => finding.severity === 'error').length,
    warning: findings.filter((finding) => finding.severity === 'warning').length,
    info: findings.filter((finding) => finding.severity === 'info').length
  }
}
