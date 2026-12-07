import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'
import {
  WORKSPACE_REPLACE_MAX_FILES,
  WORKSPACE_REPLACE_MAX_MATCHES,
  WORKSPACE_REPLACE_MAX_TEXT
} from './openidea-replace'
import type { OpenIdeaRange } from './openidea-params'

export const STRUCTURAL_SEARCH_MAX_MATCHES = 600

const queryShape = () => ({
  language: z.string().min(1).max(64),
  pattern: z.string().trim().min(1).max(WORKSPACE_REPLACE_MAX_TEXT)
})

export const OpenIdeaStructuralParams = lazyZodSchema(() =>
  WorktreeSelector.extend({
    expectedRoot: z.string().min(1).max(4096),
    operation: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('languages') }),
      z.object({
        kind: z.literal('search'),
        ...queryShape(),
        directory: z.string().min(1).max(4096).optional(),
        drafts: z
          .array(z.object({ handle: z.uuid(), version: z.number().int().nonnegative() }))
          .max(256)
      })
    ])
  })
)

export const OpenIdeaStructuralReplaceParams = lazyZodSchema(() => {
  const offset = z.number().int().nonnegative()
  const position = z.object({ line: offset, col: offset })
  return z
    .object({
      ...queryShape(),
      replacement: z.string().max(WORKSPACE_REPLACE_MAX_TEXT),
      files: z
        .array(
          z.object({
            relativePath: z.string().min(1).max(4096),
            matches: z
              .array(
                z.object({
                  range: z.object({ start: position, end: position }),
                  digest: z.string().regex(/^[0-9a-f]{64}$/)
                })
              )
              .min(1)
              .max(WORKSPACE_REPLACE_MAX_MATCHES)
          })
        )
        .min(1)
        .max(WORKSPACE_REPLACE_MAX_FILES)
    })
    .refine(
      (request) =>
        request.files.reduce((count, file) => count + file.matches.length, 0) <=
        WORKSPACE_REPLACE_MAX_MATCHES
    )
})

export type OpenIdeaStructuralOperation = z.infer<typeof OpenIdeaStructuralParams>['operation']
export type OpenIdeaStructuralReplaceRequest = z.infer<typeof OpenIdeaStructuralReplaceParams>
export type OpenIdeaStructuralFile = {
  relativePath: string
  matches: { range: OpenIdeaRange; digest: string; lineText: string; displayOffset: number }[]
}
export type OpenIdeaStructuralResult =
  | { kind: 'languages'; languages: { id: string; name: string }[] }
  | { kind: 'matches'; files: OpenIdeaStructuralFile[]; truncated: boolean }
  | { kind: 'unavailable' }
