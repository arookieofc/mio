import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from './files-target-params'
import { FileChunkRange } from './files-params'
import { requiredString } from '../rpc-param-primitives'

export const TerminalArtifactFile = lazyZodSchema(() =>
  WorktreeSelector.extend({
    grantId: requiredString('Missing terminal artifact grant'),
    absolutePath: requiredString('Missing terminal artifact path')
  })
)

export const TerminalArtifactFileWrite = lazyZodSchema(() =>
  TerminalArtifactFile.extend({
    content: z
      .unknown()
      .refine((v): v is string => typeof v === 'string', { message: 'Missing file content' })
  })
)

export const TerminalArtifactFileChunk = lazyZodSchema(() =>
  TerminalArtifactFile.extend(FileChunkRange)
)
