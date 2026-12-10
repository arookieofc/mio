import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { SshTarget } from './ssh-target'

export const SshAddPortForward = lazyZodSchema(() =>
  SshTarget.extend({
    localPort: z.number().int().min(0).max(65_535),
    remoteHost: z.string().trim().min(1).max(512),
    remotePort: z.number().int().min(1).max(65_535),
    label: z.string().trim().max(200).optional()
  })
)

export const SshEnsurePortForward = lazyZodSchema(() =>
  SshTarget.extend({
    remotePort: z.number().int().min(1).max(65_535)
  })
)

export const SshUpdatePortForward = lazyZodSchema(() =>
  SshTarget.extend({
    id: z.string().min(1),
    localPort: z.number().int().min(0).max(65_535),
    remoteHost: z.string().trim().min(1).max(512),
    remotePort: z.number().int().min(1).max(65_535),
    label: z.string().trim().max(200).optional()
  })
)

export const SshRemovePortForward = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1)
  })
)

export const SshListPortForwards = lazyZodSchema(() =>
  z.object({
    targetId: z.string().min(1).optional()
  })
)

export const SshRemoveSavedPortForward = lazyZodSchema(() =>
  SshTarget.extend({
    localPort: z.number().int().min(0).max(65_535),
    remoteHost: z.string().trim().min(1).max(512),
    remotePort: z.number().int().min(1).max(65_535)
  })
)
