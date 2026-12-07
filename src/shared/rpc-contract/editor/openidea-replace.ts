import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const WORKSPACE_REPLACE_MAX_FILES = 200
export const WORKSPACE_REPLACE_MAX_MATCHES = 2000
export const WORKSPACE_REPLACE_MAX_TEXT = 4096

export const OpenIdeaReplaceParams = lazyZodSchema(() => {
  const offset = z.number().int().nonnegative()
  const match = z.object({ line: offset, col: offset, length: offset })
  return z
    .object({
      pattern: z.string().min(1).max(WORKSPACE_REPLACE_MAX_TEXT),
      replacement: z.string().max(WORKSPACE_REPLACE_MAX_TEXT),
      caseSensitive: z.boolean(),
      wholeWord: z.boolean(),
      useRegex: z.boolean(),
      files: z
        .array(
          z.object({
            relativePath: z.string().min(1).max(4096),
            matches: z.array(match).min(1).max(WORKSPACE_REPLACE_MAX_MATCHES)
          })
        )
        .min(1)
        .max(WORKSPACE_REPLACE_MAX_FILES)
    })
    .refine(
      (value) =>
        value.files.reduce((count, file) => count + file.matches.length, 0) <=
        WORKSPACE_REPLACE_MAX_MATCHES
    )
})

export type OpenIdeaReplaceRequest = z.infer<typeof OpenIdeaReplaceParams>
