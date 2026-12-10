import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'
import type { OpenIdeaLibrarySource } from './openidea-library-source'

export function isLibraryTreeSegment(name: string): boolean {
  // oxlint-disable-next-line no-control-regex -- Archive and disk paths must use plain relative segments.
  const forbidden = /[\\/:!\x00-\x1f\x7f]/
  return name.length > 0 && name.length <= 255 && !name.startsWith('.') && !forbidden.test(name)
}

export const OpenIdeaLibraryTreeParams = lazyZodSchema(() => {
  const node = z.object({
    root: z.uuid(),
    segments: z.array(z.string().refine(isLibraryTreeSegment)).max(64)
  })
  return WorktreeSelector.extend({
    operation: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('groups'), refresh: z.boolean().optional() }),
      node.extend({ kind: z.literal('children'), offset: z.number().int().min(0).max(20_000) }),
      node.extend({ kind: z.literal('open') })
    ])
  })
})

export type OpenIdeaLibraryTreeOperation = z.infer<typeof OpenIdeaLibraryTreeParams>['operation']
export type OpenIdeaLibraryTreeEntry = { name: string; isDirectory: boolean }
export type OpenIdeaLibraryTreeGroup = {
  name: string
  roots: { id: string; name: string; archive: boolean }[]
}
export type OpenIdeaLibraryTreeResult =
  | { kind: 'groups'; groups: OpenIdeaLibraryTreeGroup[]; incomplete: boolean }
  | {
      kind: 'entries'
      entries: OpenIdeaLibraryTreeEntry[]
      nextOffset: number | null
      incomplete: boolean
    }
  | { kind: 'source'; source: OpenIdeaLibrarySource }
  | { kind: 'unavailable' }
