import type {
  MagpieModelSummary,
  MagpieQuotaEntry,
  MagpieQuotaSpan,
  MagpieUsageGroup,
  MagpieUsagePeriod,
  MagpieUsageSummary
} from '../../shared/magpie/magpie-types'

const PROBE_TIMEOUT_MS = 2500
const MODELS_TIMEOUT_MS = 5000
const TELEMETRY_TIMEOUT_MS = 10000

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function asFiniteNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asNullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return []
  }
  const result: string[] = []
  for (const item of value) {
    if (typeof item === 'string' && item.length > 0 && !result.includes(item)) {
      result.push(item)
    }
  }
  return result
}

async function fetchMagpieJson(
  url: string,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<unknown> {
  const timeoutSignal = AbortSignal.timeout(timeoutMs)
  const requestSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: requestSignal
  })
  if (!response.ok) {
    const body = (await response.text().catch(() => '')).trim()
    throw new Error(body ? `HTTP ${response.status}: ${body}` : `HTTP ${response.status}`)
  }
  const json: unknown = await response.json()
  return json
}

export async function probeMagpieGateway(
  baseUrl: string,
  signal?: AbortSignal
): Promise<{ reachable: boolean; version: string | null; error: string | null }> {
  try {
    const payload = await fetchMagpieJson(`${baseUrl}/api/hello`, PROBE_TIMEOUT_MS, signal)
    const record = asRecord(payload)
    if (!record || record.name !== 'magpie') {
      return {
        reachable: false,
        version: null,
        error: 'Endpoint did not identify as a Magpie gateway.'
      }
    }
    return {
      reachable: true,
      version: asString(record.version),
      error: null
    }
  } catch (error) {
    return {
      reachable: false,
      version: null,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

function normalizeModel(raw: unknown): MagpieModelSummary | null {
  const record = asRecord(raw)
  const id = record ? asString(record.id) : null
  if (!record || !id) {
    return null
  }
  const reasoningLevels = [
    ...new Set([
      ...asStringArray(record.reasoning_levels),
      ...asStringArray(record.supported_reasoning_levels)
    ])
  ]
  return {
    id,
    displayName: asString(record.display_name) ?? id,
    ownedBy: asString(record.owned_by),
    magpieLabel: asString(record.magpie_label),
    reasoning: Boolean(record.reasoning),
    reasoningLevels,
    contextWindow: asNullableNumber(record.context_window),
    maxOutputTokens: asNullableNumber(record.max_output_tokens),
    toolCall: Boolean(record.tool_call),
    modalities: asStringArray(record.modalities)
  }
}

export async function fetchMagpieModels(
  baseUrl: string,
  signal?: AbortSignal
): Promise<MagpieModelSummary[]> {
  const payload = asRecord(await fetchMagpieJson(`${baseUrl}/v1/models`, MODELS_TIMEOUT_MS, signal))
  const list = Array.isArray(payload?.data) ? payload.data : []
  return list.map(normalizeModel).filter((model): model is MagpieModelSummary => model !== null)
}

function normalizeQuotaSpan(raw: unknown): MagpieQuotaSpan | null {
  const record = asRecord(raw)
  const name = record ? asString(record.name) : null
  if (!record || !name) {
    return null
  }
  return {
    name,
    used: asFiniteNumber(record.used),
    remaining: asFiniteNumber(record.remaining),
    ...(typeof record.unlimited === 'boolean' ? { unlimited: record.unlimited } : {}),
    resetsAt: asString(record.resetsAt),
    display: asString(record.display),
    amount: asNullableNumber(record.amount),
    limit: asNullableNumber(record.limit),
    unit: asString(record.unit),
    pool: asString(record.pool)
  }
}

function normalizeQuota(raw: unknown): MagpieQuotaEntry | null {
  const record = asRecord(raw)
  const provider = record ? asString(record.provider) : null
  const name = record ? asString(record.name) : null
  if (!record || !provider || !name) {
    return null
  }
  const windows = Array.isArray(record.windows)
    ? record.windows
        .map(normalizeQuotaSpan)
        .filter((span): span is MagpieQuotaSpan => span !== null)
    : []
  return {
    provider,
    name,
    kind: asString(record.kind),
    plan: asString(record.plan),
    user: asString(record.user),
    balance: asString(record.balance),
    error: asString(record.error),
    windows,
    until: asString(record.until),
    readAt: asString(record.readAt),
    lastServedAt: asString(record.lastServedAt),
    last: Boolean(record.last)
  }
}

export async function fetchMagpieQuotas(
  baseUrl: string,
  signal?: AbortSignal
): Promise<MagpieQuotaEntry[]> {
  const payload = await fetchMagpieJson(`${baseUrl}/v1/magpie/quotas`, TELEMETRY_TIMEOUT_MS, signal)
  const record = asRecord(payload)
  const list = Array.isArray(payload) ? payload : Array.isArray(record?.data) ? record.data : []
  return list.map(normalizeQuota).filter((entry): entry is MagpieQuotaEntry => entry !== null)
}

function normalizeUsageGroup(raw: unknown): MagpieUsageGroup | null {
  const record = asRecord(raw)
  const id = record ? asString(record.id) : null
  if (!record || !id) {
    return null
  }
  return {
    id,
    provider: asString(record.provider),
    model: asString(record.model),
    calls: asFiniteNumber(record.calls),
    errors: asFiniteNumber(record.errors),
    retried: asFiniteNumber(record.retried),
    input: asFiniteNumber(record.input),
    output: asFiniteNumber(record.output),
    cacheRead: asFiniteNumber(record.cache_read),
    cacheWrite: asFiniteNumber(record.cache_write),
    reasoning: asFiniteNumber(record.reasoning),
    cost: asFiniteNumber(record.cost)
  }
}

function normalizeUsageGroups(value: unknown): MagpieUsageGroup[] {
  if (!Array.isArray(value)) {
    return []
  }
  return value.map(normalizeUsageGroup).filter((group): group is MagpieUsageGroup => group !== null)
}

export async function fetchMagpieUsage(
  baseUrl: string,
  period: MagpieUsagePeriod = 'today',
  signal?: AbortSignal
): Promise<MagpieUsageSummary> {
  const query = `?period=${encodeURIComponent(period)}`
  const payload = asRecord(
    await fetchMagpieJson(`${baseUrl}/v1/magpie/usage${query}`, TELEMETRY_TIMEOUT_MS, signal)
  )
  return {
    period: asString(payload?.period) ?? period,
    since: asString(payload?.since),
    calls: asFiniteNumber(payload?.calls),
    errors: asFiniteNumber(payload?.errors),
    retried: asFiniteNumber(payload?.retried),
    canceled: asFiniteNumber(payload?.canceled),
    input: asFiniteNumber(payload?.input),
    output: asFiniteNumber(payload?.output),
    cacheRead: asFiniteNumber(payload?.cache_read),
    cacheWrite: asFiniteNumber(payload?.cache_write),
    reasoning: asFiniteNumber(payload?.reasoning),
    cost: asFiniteNumber(payload?.cost),
    unpriced: asFiniteNumber(payload?.unpriced),
    sessionCount: asFiniteNumber(payload?.sessionCount),
    models: normalizeUsageGroups(payload?.models),
    agents: normalizeUsageGroups(payload?.agents),
    accounts: normalizeUsageGroups(payload?.accounts)
  }
}
