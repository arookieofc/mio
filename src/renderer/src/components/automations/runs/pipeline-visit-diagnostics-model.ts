import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import { didAutomationPrecheckPass } from '../../../../../shared/automations/launch/automation-precheck'
import type { RunTask } from './PipelineRunTrace'
import {
  pipelineInterval,
  pipelineTaskInterval,
  pipelineTestInterval,
  type PipelineInterval
} from './pipeline-critical-path-model'

const observedCategories = ['waiting', 'tool', 'working'] as const
type ObservedCategory = (typeof observedCategories)[number]
type TimeCategory = ObservedCategory | 'unattributed'
type TimedEvidence = PipelineInterval & { category: ObservedCategory }

export type PipelineTimeSplit = {
  totalMs: number
  totals: Record<TimeCategory, number>
  scope: 'visit' | 'test'
}

export function splitPipelineWallClock(
  window: PipelineInterval,
  intervals: readonly TimedEvidence[]
): Record<TimeCategory, number> {
  const events = intervals.flatMap(({ start, end, category }) => {
    const from = Math.max(start, window.start)
    const to = Math.min(end, window.end)
    return Number.isFinite(start) && Number.isFinite(end) && from < to
      ? [
          { at: from, category, delta: 1 },
          { at: to, category, delta: -1 }
        ]
      : []
  })
  events.sort((a, b) => a.at - b.at)
  const totals = { working: 0, tool: 0, waiting: 0, unattributed: 0 }
  const active = { working: 0, tool: 0, waiting: 0 }
  let cursor = window.start
  for (const { at, category, delta } of events) {
    totals[observedCategories.find((kind) => active[kind] > 0) ?? 'unattributed'] += at - cursor
    active[category] += delta
    cursor = at
  }
  totals.unattributed += window.end - cursor
  return totals
}

function workerActivityIntervals(
  journal: readonly AgentJournalRenderItem[],
  worker: PipelineInterval
): TimedEvidence[] {
  const rows = journal.filter(
    ({ observedAt, recovered }) =>
      !recovered && observedAt >= worker.start && observedAt <= worker.end
  )
  const intervals: TimedEvidence[] = []
  const unboundedActivity: number[] = []
  for (const { body, observedAt } of rows) {
    if (body.kind === 'approval' || body.kind === 'question') {
      const waiting = pipelineInterval(observedAt, body.resolution.resolvedAt)
      if (waiting && waiting.end <= worker.end) {
        intervals.push({ ...waiting, category: 'waiting' })
      } else {
        unboundedActivity.push(observedAt)
      }
    }
    if (body.kind === 'tool-call') {
      // A journal tool row can first appear after execution, so its placement cannot anchor a duration.
      unboundedActivity.push(observedAt)
    }
  }
  const first = Math.min(...rows.map(({ observedAt }) => observedAt))
  for (const { body } of rows) {
    if (body.kind !== 'turn' || body.state !== 'completed') {
      continue
    }
    const turn = pipelineInterval(body.startedAt, body.completedAt, body.durationMs)
    if (
      turn &&
      turn.start >= first &&
      turn.end <= worker.end &&
      !unboundedActivity.some((at) => at >= turn.start && at <= turn.end)
    ) {
      intervals.push({ ...turn, category: 'working' })
    }
  }
  return intervals
}

export function pipelineVisitTimeSplit(
  task: RunTask,
  visit: PipelineVisit,
  worker?: PipelineInterval,
  journal?: readonly AgentJournalRenderItem[]
): PipelineTimeSplit | undefined {
  const taskWindow = pipelineTaskInterval(task)
  const test = visit.test && pipelineTestInterval(visit.test)
  const window = taskWindow ?? test
  if (!window || window.end <= window.start) {
    return undefined
  }
  const intervals = worker && journal ? workerActivityIntervals(journal, worker) : []
  if (test) {
    intervals.push({ ...test, category: 'tool' })
  }
  return {
    scope: taskWindow ? 'visit' : 'test',
    totalMs: window.end - window.start,
    totals: splitPipelineWallClock(window, intervals)
  }
}

type ArtifactKind =
  | 'command'
  | 'error'
  | 'stderr'
  | 'stdout'
  | 'revision'
  | 'report'
  | 'routes'
  | 'pull-request'
type Artifact = { kind: ArtifactKind; value: string; truncated?: boolean }

type FailureSignal =
  | {
      kind: 'test-timeout' | 'test-error' | 'test-incomplete' | 'visit-limit' | 'worker-report'
      artifacts: Artifact[]
    }
  | { kind: 'test-exit'; code: number; artifacts: Artifact[] }
  | { kind: 'github-check'; name: string; url?: string; artifacts: Artifact[] }
  | { kind: 'github-checks' | 'github-changed'; artifacts: Artifact[] }

export type PipelineFailureEvidence = { signals: FailureSignal[]; needsInspection: boolean }

function secureLink(url?: string) {
  const parsed = url && URL.parse(url)
  return parsed && parsed.protocol === 'https:' && !parsed.username && !parsed.password
    ? parsed.href
    : undefined
}

export function pipelineVisitFailureEvidence(
  task: RunTask,
  visit: PipelineVisit
): PipelineFailureEvidence | undefined {
  const signals: FailureSignal[] = []
  const test = visit.test
  if (test && !didAutomationPrecheckPass(test)) {
    const artifacts: Artifact[] = [{ kind: 'command', value: test.command }]
    if (test.stderr) {
      artifacts.push({ kind: 'stderr', value: test.stderr, truncated: test.stderrTruncated })
    }
    if (test.stdout) {
      artifacts.push({ kind: 'stdout', value: test.stdout, truncated: test.stdoutTruncated })
    }
    if (test.headSha) {
      artifacts.push({ kind: 'revision', value: test.headSha })
    }
    if (test.error) {
      artifacts.push({ kind: 'error', value: test.error })
    }
    if (test.timedOut) {
      signals.push({ kind: 'test-timeout', artifacts })
    } else if (test.error) {
      signals.push({ kind: 'test-error', artifacts })
    } else if (test.exitCode !== null && test.exitCode !== 0) {
      signals.push({ kind: 'test-exit', code: test.exitCode, artifacts })
    } else {
      signals.push({ kind: 'test-incomplete', artifacts })
    }
  }
  const github = visit.github
  const pullRequest = secureLink(github?.url)
  if (github && pullRequest && URL.parse(pullRequest)?.origin === 'https://github.com') {
    const artifacts: Artifact[] = [
      { kind: 'pull-request', value: pullRequest },
      { kind: 'revision', value: github.headSha }
    ]
    if (github.kind === 'checks' && github.state === 'failed') {
      const failed = github.checks.filter((check) => check.state === 'failed')
      for (const check of failed) {
        signals.push({
          kind: 'github-check',
          name: check.name,
          url: secureLink(check.url),
          artifacts
        })
      }
      if (!failed.length) {
        signals.push({ kind: 'github-checks', artifacts })
      }
    }
    if (github.kind === 'merge' && github.state === 'changed') {
      signals.push({ kind: 'github-changed', artifacts })
    }
  }
  if (visit.rejected) {
    signals.push({
      kind: 'visit-limit',
      artifacts: visit.rejected.length ? [{ kind: 'routes', value: visit.rejected.join(', ') }] : []
    })
  }
  const workerFailed = task.status === 'failed' || visit.routeEvidence?.reason === 'worker-failed'
  if (workerFailed && task.result?.trim()) {
    signals.push({ kind: 'worker-report', artifacts: [{ kind: 'report', value: task.result }] })
  }
  if (workerFailed || signals.length) {
    return { signals, needsInspection: !signals.some(({ kind }) => kind !== 'worker-report') }
  }
  return undefined
}
