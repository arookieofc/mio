import { z } from 'zod'
import { EpochMsSchema, GenerationSchema, OpaqueIdSchema } from './wire-scalars.js'

export const ConfirmableResumeTupleSchema = z
  .object({
    basisConnId: OpaqueIdSchema,
    owningControlGeneration: GenerationSchema,
    relayDeviceId: OpaqueIdSchema,
    acceptedCredentialVersion: z.number().int().positive(),
    acceptedAs: z.enum(['current', 'grace']),
    confirmDeadline: EpochMsSchema
  })
  .strict()

export type ConfirmableResumeTuple = z.infer<typeof ConfirmableResumeTupleSchema>
