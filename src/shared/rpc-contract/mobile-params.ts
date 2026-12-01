import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { z } from 'zod'

export const MobilePairingQrParams = lazyZodSchema(() =>
  z
    .object({
      address: z.string().trim().min(1).optional(),
      connectionMode: z.enum(['automatic', 'local-only']).optional(),
      rotate: z.boolean().optional()
    })
    .strict()
)

export const MobileRuntimePairingUrlParams = lazyZodSchema(() =>
  z
    .object({
      address: z.string().trim().min(1).optional(),
      rotate: z.boolean().optional(),
      reach: z.enum(['this-computer', 'network']).optional()
    })
    .strict()
)

export const MobileDeviceIdParams = lazyZodSchema(() =>
  z.object({
    deviceId: z.string().trim().min(1)
  })
)

export const OrcaProfileSelectOrgParams = lazyZodSchema(() =>
  z.object({
    orgId: z.string().trim().min(1)
  })
)

export const OrcaProfileCreateCloudLinkedParams = lazyZodSchema(() =>
  z
    .object({
      orgId: z.string().trim().min(1).optional(),
      name: z.string().trim().min(1).optional()
    })
    .strict()
)
