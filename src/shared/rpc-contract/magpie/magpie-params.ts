import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const MagpieStatusParams = lazyZodSchema(() => z.object({}))

export const MagpieModelsParams = lazyZodSchema(() => z.object({}))

export const MagpieQuotasParams = lazyZodSchema(() => z.object({}))

export const MagpieUsageParams = lazyZodSchema(() =>
  z.object({
    period: z.enum(['today', 'week', 'month', 'all']).optional()
  })
)

export const MagpieStartWebParams = lazyZodSchema(() => z.object({}))

export const MagpieStopWebParams = lazyZodSchema(() => z.object({}))

export const MagpieStartGatewayParams = lazyZodSchema(() => z.object({}))

export const MagpieStopGatewayParams = lazyZodSchema(() => z.object({}))

export const MagpieAgentsParams = lazyZodSchema(() => z.object({}))

export const MagpieSetAgentModelParams = lazyZodSchema(() =>
  z.object({
    agent: z.string(),
    model: z.string(),
    effort: z.string().optional()
  })
)

export const MagpieDisconnectAgentParams = lazyZodSchema(() =>
  z.object({
    agent: z.string()
  })
)

export const MagpieProfilesParams = lazyZodSchema(() => z.object({}))

export const MagpieSaveProfileParams = lazyZodSchema(() =>
  z.object({
    name: z.string()
  })
)

export const MagpieUseProfileParams = lazyZodSchema(() =>
  z.object({
    name: z.string()
  })
)

export const MagpieDeleteProfileParams = lazyZodSchema(() =>
  z.object({
    name: z.string()
  })
)

export const MagpieGroupsParams = lazyZodSchema(() => z.object({}))

export const MagpieSyncParams = lazyZodSchema(() => z.object({}))

export const MagpieAccountsParams = lazyZodSchema(() =>
  z.object({
    agent: z.string().optional()
  })
)

export const MagpieSwitchAccountParams = lazyZodSchema(() =>
  z.object({
    agent: z.string(),
    target: z.string()
  })
)

export const MagpieRefreshAccountsParams = lazyZodSchema(() => z.object({}))

export const MagpieProvidersParams = lazyZodSchema(() => z.object({}))

export const MagpieSessionsParams = lazyZodSchema(() =>
  z.object({
    days: z.number().int().min(1).max(90).optional()
  })
)

export const MagpieLogsParams = lazyZodSchema(() =>
  z.object({
    lines: z.number().int().min(1).max(200).optional()
  })
)
