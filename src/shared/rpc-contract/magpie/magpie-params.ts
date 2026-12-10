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
