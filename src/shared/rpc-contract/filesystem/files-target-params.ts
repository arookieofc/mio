import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { requiredString } from '../rpc-param-primitives'

export const WorktreeSelector = lazyZodSchema(() =>
  z.object({
    worktree: requiredString('Missing worktree selector')
  })
)

// Why: optional so older hosts ignore it and older clients keep the legacy trailing batch window;
// unknown future values fall back to legacy instead of rejecting the subscription.
export const FileWatch = lazyZodSchema(() =>
  WorktreeSelector.extend({
    batchCadence: z.enum(['interval']).optional().catch(undefined)
  })
)

export type FileWatchBatchCadence = NonNullable<z.infer<typeof FileWatch>['batchCadence']>

export const FileOpen = lazyZodSchema(() =>
  WorktreeSelector.extend({
    relativePath: requiredString('Missing relative path')
  })
)
