import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { z } from 'zod'

export const WslHostAddParams = lazyZodSchema(() =>
  z.object({
    distro: z.string().min(1),
    startIfStopped: z.boolean().optional()
  })
)

export const WslHostEnvironmentParams = lazyZodSchema(() =>
  z.object({
    environmentId: z.string().min(1)
  })
)

export const WslHostConnectParams = lazyZodSchema(() =>
  WslHostEnvironmentParams.extend({
    intent: z.enum(['update', 'force']).optional(),
    force: z.boolean().optional()
  })
)

export const WslHostVisibleWorkParams = lazyZodSchema(() =>
  z.object({
    environmentIds: z.array(z.string().min(1))
  })
)
