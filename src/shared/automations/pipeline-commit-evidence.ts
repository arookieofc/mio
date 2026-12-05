import type { PipelineExecution } from './automation-pipeline'

export type PipelineCommitEvidence =
  | { kind: 'test'; sha: string; observedThrough: number }
  | { kind: 'commit'; sha: string; observedThrough: number; paths?: string[] }

/** Link each attempt to the latest commit evidence downstream of its output. */
export function pipelineCommitsByTask(
  state: PipelineExecution
): Map<string, PipelineCommitEvidence> {
  const parentsByTask = new Map(state.visits.map(({ taskId, parents }) => [taskId, parents]))
  const events: { parents: string[]; evidence: PipelineCommitEvidence }[] = []
  for (const { parents, test } of state.visits) {
    if (test?.commitSha) {
      events.push({
        parents,
        evidence: {
          kind: 'commit',
          sha: test.commitSha,
          observedThrough: test.startedAt,
          paths: test.commitPaths
        }
      })
    } else if (test?.headSha) {
      events.push({
        parents,
        evidence: { kind: 'test', sha: test.headSha, observedThrough: test.startedAt }
      })
    }
  }
  events.sort((left, right) => right.evidence.observedThrough - left.evidence.observedThrough)
  const byTask = new Map<string, PipelineCommitEvidence>()
  for (const { parents, evidence } of events) {
    const pending = new Set(parents)
    for (const taskId of pending) {
      if (!parentsByTask.has(taskId)) {
        continue
      }
      const current = byTask.get(taskId)
      if (
        !current ||
        (evidence.kind === 'commit' && current.kind === 'test' && current.sha === evidence.sha)
      ) {
        byTask.set(taskId, evidence)
      }
      for (const parent of parentsByTask.get(taskId) ?? []) {
        pending.add(parent)
      }
    }
  }
  return byTask
}
