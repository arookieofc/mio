import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const SshTarget = lazyZodSchema(() =>
  z.object({
    targetId: z.string().min(1)
  })
)
