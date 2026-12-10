export type MagpieUsagePeriod = 'today' | 'week' | 'month' | 'all'

export type MagpieBinaryInfo = {
  found: boolean
  path: string | null
}

export type MagpieGatewayInfo = {
  configuredPort: number
  baseUrl: string
  reachable: boolean
  version: string | null
  error: string | null
  managedByMio: boolean
  role: string | null
  pid: number | null
}

export type MagpieGatewayControlPlaneInfo = {
  running: boolean
  managedByMio: boolean
  baseUrl: string | null
  port: number | null
  pid: number | null
  role: string | null
  error: string | null
}

export type MagpieWebControlPlaneInfo = {
  running: boolean
  managedByMio: boolean
  url: string | null
  port: number | null
  pid: number | null
  error: string | null
}

export type MagpieStatusSnapshot = {
  binary: MagpieBinaryInfo
  gateway: MagpieGatewayInfo
  web: MagpieWebControlPlaneInfo
}

export type MagpieAgentSummary = {
  agent: string
  displayName: string
  model: string | null
  effort: string | null
  configPath: string | null
  connected: boolean
}

export type MagpieAgentsResponse = {
  agents: MagpieAgentSummary[]
}

export type MagpieProfileAgentSnapshot = {
  agent: string
  model: string
}

export type MagpieProfileSummary = {
  name: string
  agents: MagpieProfileAgentSnapshot[]
  extraAgents: number
  libraryServers: number
  summary: string | null
}

export type MagpieProfilesResponse = {
  profiles: MagpieProfileSummary[]
}

export type MagpieRoutingGroupMember = {
  id: string
  available: boolean
  note: string | null
}

export type MagpieRoutingGroup = {
  name: string
  id: string
  strategy: string | null
  rules: number | null
  readyMembers: number
  totalMembers: number
  members: MagpieRoutingGroupMember[]
  activeAgents: string[]
}

export type MagpieGroupsResponse = {
  groups: MagpieRoutingGroup[]
}

export type MagpieSyncResponse = {
  output: string
}

export type MagpieModelSummary = {
  id: string
  displayName: string
  ownedBy: string | null
  magpieLabel: string | null
  reasoning: boolean
  reasoningLevels: string[]
  contextWindow: number | null
  maxOutputTokens: number | null
  toolCall: boolean
  modalities: string[]
}

export type MagpieModelsResponse = {
  baseUrl: string
  models: MagpieModelSummary[]
}

export type MagpieQuotaSpan = {
  name: string
  used: number
  remaining: number
  unlimited?: boolean
  resetsAt: string | null
  display: string | null
  amount: number | null
  limit: number | null
  unit: string | null
  pool: string | null
}

export type MagpieQuotaEntry = {
  provider: string
  name: string
  kind: string | null
  plan: string | null
  user: string | null
  balance: string | null
  error: string | null
  windows: MagpieQuotaSpan[]
  until: string | null
  readAt: string | null
  lastServedAt: string | null
  last: boolean
}

export type MagpieQuotasResponse = {
  quotas: MagpieQuotaEntry[]
}

export type MagpieUsageGroup = {
  id: string
  provider: string | null
  model: string | null
  calls: number
  errors: number
  retried: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  reasoning: number
  cost: number
}

export type MagpieUsageSummary = {
  period: string
  since: string | null
  calls: number
  errors: number
  retried: number
  canceled: number
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  reasoning: number
  cost: number
  unpriced: number
  sessionCount: number
  models: MagpieUsageGroup[]
  agents: MagpieUsageGroup[]
  accounts: MagpieUsageGroup[]
}
