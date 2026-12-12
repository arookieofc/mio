import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import {
  MAGPIE_GROUP_ROUTING_STRATEGIES,
  MAGPIE_GROUP_STAYS_MODES,
  MAGPIE_REQUEST_WINDOWS
} from '../../magpie/magpie-mutation-types'

export const MagpiePresetsParams = lazyZodSchema(() => z.object({}))

export const MagpieAddProviderParams = lazyZodSchema(() =>
  z.discriminatedUnion('mode', [
    z.object({
      mode: z.literal('preset'),
      preset: z.string(),
      apiKey: z.string().optional(),
      id: z.string().optional(),
      name: z.string().optional()
    }),
    z.object({
      mode: z.literal('custom'),
      name: z.string(),
      id: z.string().optional(),
      endpointKind: z.enum(['url', 'anthropic', 'responses', 'gemini']),
      url: z.string(),
      apiKey: z.string().optional(),
      models: z.string().optional()
    })
  ])
)

export const MagpieSetProviderEnabledParams = lazyZodSchema(() =>
  z.object({
    id: z.string(),
    enabled: z.boolean()
  })
)

export const MagpieSetProviderKeyParams = lazyZodSchema(() =>
  z.object({
    id: z.string(),
    apiKey: z.string()
  })
)

export const MagpieProviderIdParams = lazyZodSchema(() =>
  z.object({
    id: z.string()
  })
)

export const MagpieGroupIdParams = lazyZodSchema(() =>
  z.object({
    id: z.string()
  })
)

export const MagpieAddGroupParams = lazyZodSchema(() =>
  z.object({
    name: z.string(),
    models: z.array(z.string()).min(1),
    routing: z.enum(MAGPIE_GROUP_ROUTING_STRATEGIES).optional(),
    stays: z.enum(MAGPIE_GROUP_STAYS_MODES).optional()
  })
)

export const MagpieUpdateGroupParams = lazyZodSchema(() =>
  z.object({
    id: z.string(),
    name: z.string().optional(),
    models: z.array(z.string()).min(1).optional(),
    routing: z.enum(MAGPIE_GROUP_ROUTING_STRATEGIES).optional(),
    stays: z.enum(MAGPIE_GROUP_STAYS_MODES).optional(),
    note: z.string().optional(),
    pick: z.string().optional()
  })
)

export const MagpieAddGroupRuleParams = lazyZodSchema(() =>
  z.object({
    groupId: z.string(),
    useModels: z.array(z.string()).min(1),
    useEffort: z.string().optional(),
    tokens: z.string().optional(),
    images: z.boolean().optional(),
    effort: z.string().optional(),
    agents: z.array(z.string()).optional(),
    intent: z.string().optional(),
    compact: z.boolean().optional(),
    time: z.string().optional(),
    days: z.string().optional(),
    tz: z.string().optional()
  })
)

export const MagpieDeleteGroupRuleParams = lazyZodSchema(() =>
  z.object({
    groupId: z.string(),
    index: z.number().int().min(1)
  })
)

export const MagpieMoveGroupRuleParams = lazyZodSchema(() =>
  z.object({
    groupId: z.string(),
    from: z.number().int().min(1),
    to: z.number().int().min(1)
  })
)

export const MagpieForgetAccountParams = lazyZodSchema(() =>
  z.object({
    agent: z.string(),
    target: z.string()
  })
)

export const MagpieAccountAddStreamParams = lazyZodSchema(() =>
  z.object({
    agent: z.string(),
    host: z.string().optional()
  })
)

export const MagpieRequestsParams = lazyZodSchema(() =>
  z.object({
    window: z.enum(MAGPIE_REQUEST_WINDOWS).optional(),
    limit: z.number().int().min(1).max(200).optional(),
    provider: z.string().optional(),
    account: z.string().optional()
  })
)

export const MagpieLogsStreamParams = lazyZodSchema(() =>
  z.object({
    lines: z.number().int().min(1).max(200).optional()
  })
)
