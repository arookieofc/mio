import type { MagpieRoutingGroupMember, MagpieSubscriptionAccount } from './magpie-types'

export type MagpieProviderPreset = {
  section: string
  name: string
  id: string
  added: boolean
  requiresKey: boolean
}

export type MagpiePresetsResponse = {
  presets: MagpieProviderPreset[]
}

export type MagpieProviderEndpointKind = 'url' | 'anthropic' | 'responses' | 'gemini'

export type MagpieAddProviderInput =
  | {
      mode: 'preset'
      preset: string
      apiKey?: string
      id?: string
      name?: string
    }
  | {
      mode: 'custom'
      name: string
      id?: string
      endpointKind: MagpieProviderEndpointKind
      url: string
      apiKey?: string
      models?: string
    }

export type MagpieProviderTestResponse = {
  id: string
  ok: boolean
  output: string
}

export const MAGPIE_GROUP_ROUTING_STRATEGIES = [
  'smart',
  'order',
  'rotate',
  'usage',
  'pace',
  'weight',
  'free',
  'fast',
  'cheap',
  'drain',
  'pace-drain',
  'expiring',
  'free-cheap',
  'fit',
  'manual'
] as const

export type MagpieGroupRoutingStrategy = (typeof MAGPIE_GROUP_ROUTING_STRATEGIES)[number]

export const MAGPIE_GROUP_STAYS_MODES = ['auto', 'session', 'turn', 'off', 'strict'] as const

export type MagpieGroupStaysMode = (typeof MAGPIE_GROUP_STAYS_MODES)[number]

export type MagpieRoutingGroupRule = {
  index: number
  summary: string
}

export type MagpieRoutingGroupDetail = {
  name: string
  id: string
  strategy: string | null
  stays: string | null
  note: string | null
  classifier: string | null
  members: MagpieRoutingGroupMember[]
  rules: MagpieRoutingGroupRule[]
}

export type MagpieGroupRuleAddInput = {
  groupId: string
  useModels: string[]
  useEffort?: string
  tokens?: string
  images?: boolean
  effort?: string
  agents?: string[]
  intent?: string
  compact?: boolean
  time?: string
  days?: string
  tz?: string
}

export type MagpieAccountLoginEvent =
  | { type: 'started'; agent: string }
  | { type: 'output'; line: string; authUrl: string | null; deviceCode: string | null }
  | {
      type: 'done'
      ok: boolean
      message: string
      accounts?: MagpieSubscriptionAccount[]
    }

export const MAGPIE_REQUEST_WINDOWS = ['15m', '1h', '6h', '24h', '7d'] as const

export type MagpieRequestWindow = (typeof MAGPIE_REQUEST_WINDOWS)[number]

export type MagpieRequestEntry = {
  time: string
  agent: string | null
  requestedModel: string | null
  provider: string | null
  model: string | null
  servedModel: string | null
  effort: string | null
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  reasoningTokens: number
  costUsd: number | null
  durationMs: number | null
  ttftMs: number | null
  status: number | null
  error: boolean
  errorMessage: string | null
  account: string | null
  tries: number | null
}

export type MagpieRequestsResponse = {
  window: MagpieRequestWindow
  requests: MagpieRequestEntry[]
}

export type MagpieLogStreamEvent =
  | { type: 'ready' }
  | { type: 'lines'; lines: string[] }
  | { type: 'error'; message: string }
  | { type: 'end' }
