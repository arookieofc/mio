import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'
import type { OpenIdeaPosition } from './openidea-params'

export const OpenIdeaFileUsagesParams = lazyZodSchema(() =>
  WorktreeSelector.extend({
    expectedRoot: z.string().min(1),
    relativePath: z.string().min(1)
  })
)

export type OpenIdeaFileUsage = {
  relativePath: string
  position: OpenIdeaPosition
}

export type OpenIdeaFileUsagesResult =
  | { kind: 'checked'; usages: OpenIdeaFileUsage[]; incomplete: boolean }
  | { kind: 'unavailable' }
