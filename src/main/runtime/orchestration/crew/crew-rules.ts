import type { OrchestrationCrewRow } from '../../../../shared/orchestration/orchestration-crew'
import type { CrewAssignmentRow } from './crew-query'
import { buildOrchestrationTaskDisplayMetadata } from '../../../../shared/orchestration/orchestration-task-display'
import type { TaskRow } from '../db/orchestration-records'

export function crewTaskDisplay(
  task: Pick<TaskRow, 'spec' | 'task_title' | 'display_name'> | undefined
) {
  return typeof task?.spec === 'string'
    ? buildOrchestrationTaskDisplayMetadata({
        spec: task.spec,
        taskTitle: task.task_title,
        displayName: task.display_name
      })
    : { taskTitle: '', displayName: '' }
}

export function creatorFirstParent<T>(
  creator: T | undefined,
  coordinator: T | undefined,
  coordinatorIsSelf: boolean
): T | undefined {
  return creator ?? (coordinatorIsSelf ? undefined : coordinator)
}

export function crewDisplayName(...names: (string | null | undefined)[]): string | null {
  return names.find((name) => Boolean(name)) || null
}

export function crewMessagePreview(body: string): string {
  // One extra UTF-16 unit distinguishes a full ASCII preview from a longer body.
  const bytes = Buffer.from(body.slice(0, 1025))
  return bytes.length <= 1024
    ? body
    : `${bytes
        .subarray(0, 1021)
        .toString('utf8')
        .replace(/\uFFFD$/, '')}…`
}

export function crewAssignmentHandoff(
  assignment: CrewAssignmentRow
): OrchestrationCrewRow['handoff'] {
  const prompt = crewMessagePreview(assignment.spec)
  if (!assignment.handoff_result) {
    return { prompt }
  }
  const report: unknown = JSON.parse(assignment.handoff_result)
  if (
    typeof report !== 'object' ||
    !report ||
    !('provenance' in report) ||
    report.provenance !== 'worker_report'
  ) {
    return { prompt }
  }
  const reply =
    'body' in report && typeof report.body === 'string' && report.body.trim()
      ? report.body
      : 'subject' in report && typeof report.subject === 'string'
        ? report.subject
        : undefined
  const files = [
    ...('filesModified' in report && Array.isArray(report.filesModified)
      ? report.filesModified
      : []),
    ...('reportPath' in report ? [report.reportPath] : [])
  ]
    .filter(
      (path: unknown): path is string => typeof path === 'string' && Buffer.byteLength(path) <= 1024
    )
    .slice(0, 20)
  return {
    prompt,
    ...(reply ? { reply: crewMessagePreview(reply) } : {}),
    ...(files.length ? { files } : {})
  }
}
