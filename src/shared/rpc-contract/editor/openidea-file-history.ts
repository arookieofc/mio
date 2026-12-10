import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { FileOpen } from '../filesystem/files-target-params'

export const OpenIdeaFileHistoryParams = lazyZodSchema(() =>
  FileOpen.extend({
    operation: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('list') }),
      z.object({ kind: z.literal('read'), revision: z.string().regex(/^[0-9a-f]{64}$/) })
    ])
  })
)
export type OpenIdeaFileHistoryOperation = z.infer<typeof OpenIdeaFileHistoryParams>['operation']

export type OpenIdeaFileRevision = {
  id: string
  timestampMs: number
  label: string
}

export type OpenIdeaFileHistoryResult =
  | { kind: 'list'; revisions: OpenIdeaFileRevision[] }
  | { kind: 'read'; text: string }
