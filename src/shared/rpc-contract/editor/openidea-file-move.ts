import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'
import type { OpenIdeaRenameFile } from './openidea-document'

export const OpenIdeaFileMoveParams = lazyZodSchema(() =>
  WorktreeSelector.extend({
    expectedRoot: z.string().min(1),
    operation: z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('preview'),
        from: z.string().min(1),
        to: z.string().min(1),
        drafts: z.array(z.string().min(1)).max(4096)
      }),
      z.object({
        kind: z.literal('transition'),
        ticket: z.uuid(),
        revision: z.number().int().nonnegative()
      }),
      z.object({ kind: z.literal('discard'), ticket: z.uuid() }),
      z.object({ kind: z.literal('status'), ticket: z.uuid() })
    ])
  })
)
export type FileMoveOperation = z.infer<typeof OpenIdeaFileMoveParams>['operation']
export type FileMovePreview = {
  kind: 'preview'
  ticket: string
  files: OpenIdeaRenameFile[]
  warnings: string[]
}
export type FileMoveResult =
  | FileMovePreview
  | { kind: 'refused'; reason: string }
  | { kind: 'plain'; warnings?: string[] }
  | { kind: 'revision'; revision: number }
  | { kind: 'discarded' }
