import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'

export const OpenIdeaLibrarySourceParams = lazyZodSchema(() =>
  WorktreeSelector.extend({ handle: z.uuid() })
)

export type OpenIdeaLibrarySource = { handle: string; title: string }
export type OpenIdeaLibrarySourceResult = { kind: 'source'; text: string } | { kind: 'unavailable' }
