import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { FileOpen } from '../filesystem/files-target-params'

export const OpenIdeaTestCounterpartsParams = lazyZodSchema(() =>
  FileOpen.extend({
    className: z
      .string()
      .max(160)
      .regex(/^[\p{L}_$][\p{L}\p{N}_$]*$/u)
      .optional()
  })
)

export type OpenIdeaTestCounterparts = {
  direction: 'test' | 'source'
  files: string[]
  indexing: boolean
  truncated: boolean
  creation?: OpenIdeaTestCreation
}

export type OpenIdeaTestCreation = {
  relativePath: string
  content: string
  fingerprint: string
}

export const OpenIdeaCreateTestParams = lazyZodSchema(() =>
  FileOpen.extend({ fingerprint: z.string().regex(/^[a-f0-9]{64}$/u) })
)
