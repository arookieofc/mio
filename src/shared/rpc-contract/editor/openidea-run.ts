import type { WorkspaceDebugPreset } from './openidea-debug'
import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'

export const OpenIdeaSourceTest = lazyZodSchema(() =>
  z.object({
    relativePath: z.string().min(1).max(32768),
    line: z.number().int().positive().max(1_000_000),
    name: z.string().min(1).max(512)
  })
)
export type OpenIdeaSourceTest = z.infer<typeof OpenIdeaSourceTest>

export const OpenIdeaRunParams = lazyZodSchema(() => {
  const handle = z.uuid()
  return WorktreeSelector.extend({
    operation: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('catalog') }),
      z.object({
        kind: z.literal('debugPresets'),
        activeFile: z.string().min(1).max(32768),
        taskProtocol: z.literal(1).optional()
      }),
      z.object({
        kind: z.literal('start'),
        handle,
        configId: z.string().min(1).max(4096),
        activeFile: z.string().min(1).max(32768).optional(),
        revision: z.string().length(64)
      }),
      z.object({ kind: z.literal('startTest'), handle, test: OpenIdeaSourceTest }),
      z.object({
        kind: z.literal('read'),
        handle,
        offset: z.number().int().nonnegative(),
        revision: z.string().max(100).optional()
      }),
      z.object({ kind: z.literal('stop'), handle }),
      z.object({ kind: z.literal('source'), handle, index: z.number().int().nonnegative() })
    ])
  })
})
export const OpenIdeaTrustRunProject = lazyZodSchema(() =>
  WorktreeSelector.extend({ expectedRoot: z.string().min(1) })
)

export type OpenIdeaRunOperation = z.infer<typeof OpenIdeaRunParams>['operation']
export type ProjectRunConfig = { id: string; name: string; isTest: boolean; revision: string }
export type ProjectRunSummary = {
  handle: string
  name: string
  startedAt: number
  state: 'starting' | 'running' | 'stopping' | 'collecting' | 'finished' | 'stopped' | 'error'
}
export type ProjectTestCase = {
  index: number
  className: string
  name: string
  status: 'passed' | 'failed' | 'skipped'
  durationMs: number | null
  detail: string
}
export type ProjectRunSnapshot = ProjectRunSummary & {
  revision: string
  exitCode: number | null
  error: string
  output: string
  debugReady?: boolean
  taskProblemCount?: number
  outputEnd?: number
  omitted: boolean
  tests: ProjectTestCase[]
  total: number
  failed: number
  offset: number
}
export type OpenIdeaRunResult =
  | { kind: 'restricted'; root: string }
  | {
      kind: 'catalog'
      configs: ProjectRunConfig[]
      runs: ProjectRunSummary[]
      sourceTestProtocol?: 1
    }
  | { kind: 'debugPresets'; presets: WorkspaceDebugPreset[] }
  | { kind: 'unchanged' }
  | { kind: 'run'; run: ProjectRunSnapshot }
  | { kind: 'source'; location: { relativePath: string; line: number; column: number } | null }
