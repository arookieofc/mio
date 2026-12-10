import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const AddClaudeAccountParams = lazyZodSchema(() =>
  z.object({
    runtime: z.enum(['host', 'wsl']).optional(),
    wslDistro: z.string().nullish(),
    copyLink: z.boolean().optional()
  })
)

export const ReauthenticateClaudeAccountParams = lazyZodSchema(() =>
  z.object({
    accountId: z.string().min(1, 'Missing accountId'),
    copyLink: z.boolean().optional()
  })
)

export const AddCodexAccountParams = lazyZodSchema(() =>
  z.object({
    runtime: z.enum(['host', 'wsl']).optional(),
    wslDistro: z.string().nullish()
  })
)

export const ReauthenticateCodexAccountParams = lazyZodSchema(() =>
  z.object({
    accountId: z.string().min(1, 'Missing accountId'),
    activateIfSelectionWasEmpty: z.boolean().optional()
  })
)
