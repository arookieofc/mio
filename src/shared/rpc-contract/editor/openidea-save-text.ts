import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { FileOpen } from '../filesystem/files-target-params'
import type { OpenIdeaTextEdit } from './openidea-document'

export const OpenIdeaSaveTextParams = lazyZodSchema(() =>
  FileOpen.extend({
    expectedRoot: z.string().min(1).max(32_767),
    text: z.string().max(1_000_000),
    action: z.enum(['format', 'organizeImports'])
  })
)

export type OpenIdeaSaveTextAction = z.infer<typeof OpenIdeaSaveTextParams>['action']
export type OpenIdeaSaveTextResult =
  | { kind: 'textEdits'; edits: OpenIdeaTextEdit[] }
  | { kind: 'unavailable' }
