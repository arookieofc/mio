import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'
import type { OpenIdeaDiagnostic } from './openidea-document'

export const PROBLEM_SEVERITIES = ['error', 'warning', 'info', 'hint'] as const
export const PROBLEMS_PAGE_SIZE = 25
export const OpenIdeaProblemsParams = lazyZodSchema(() => {
  const index = z.number().int().nonnegative()
  return WorktreeSelector.extend({
    operation: z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('read'),
        offset: index,
        severity: z.enum(PROBLEM_SEVERITIES).optional(),
        tasks: z
          .object({
            offset: index,
            severity: z.enum(PROBLEM_SEVERITIES).optional(),
            handle: z.uuid().optional()
          })
          .optional()
      }),
      z.object({
        kind: z.literal('start'),
        previous: z.uuid().nullable(),
        drafts: z
          .array(z.object({ handle: z.uuid(), version: index }))
          .max(4096)
          .optional()
      }),
      z.object({ kind: z.literal('cancel'), handle: z.uuid() }),
      z.object({ kind: z.literal('source'), handle: z.uuid(), index }),
      z.object({ kind: z.literal('taskSource'), handle: z.uuid(), index })
    ])
  })
})
export type ProblemsOperation = z.infer<typeof OpenIdeaProblemsParams>['operation']
export type ProblemLocation = { relativePath: string; line: number; column: number }
export type WorkspaceProblem = ProblemLocation &
  Pick<OpenIdeaDiagnostic, 'severity' | 'message' | 'source' | 'code'> & { index: number }
export type InspectionSummary = {
  files: number
  problems: number
  skipped: number
  failed: number
  cancelled: boolean
}
export type ProblemsPage = {
  handle: string
  state: 'running' | 'cancelling' | 'cancelled' | 'finished' | 'error' | 'restricted'
  restrictedRoot: string | null
  error: string
  done: number
  total: number
  problems: number
  summary: InspectionSummary | null
  stored: number
  matching: number
  items: WorkspaceProblem[]
}
export type TaskProblemPage = {
  stored: number
  total: number
  matching: number
  active: boolean
  items: (WorkspaceProblem & { runHandle: string; task: string })[]
}
export type ProblemsResult =
  | { kind: 'page'; page: ProblemsPage | null; tasks?: TaskProblemPage }
  | { kind: 'source'; location: ProblemLocation | null }
