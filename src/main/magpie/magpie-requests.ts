import {
  MAGPIE_REQUEST_WINDOWS,
  type MagpieRequestEntry,
  type MagpieRequestWindow
} from '../../shared/magpie/magpie-types'
import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'
import { assertMagpieProviderId } from './magpie-provider-mutations'
import { redactMagpieSecrets } from './magpie-secret-redaction'

export type MagpieRequestsOptions = MagpieCliOptions

const REQUESTS_TIMEOUT_MS = 30000
const REQUESTS_MAX_OUTPUT_BYTES = 2 * 1024 * 1024
const DEFAULT_LIMIT = 50
const WINDOWS = new Set<string>(MAGPIE_REQUEST_WINDOWS)
const CONTROL_OR_NEWLINE = /\p{Cc}/u

export function normalizeMagpieRequestWindow(window: string | undefined): MagpieRequestWindow {
  if (window === undefined) {
    return '1h'
  }
  const normalized = window.trim()
  if (!WINDOWS.has(normalized)) {
    throw new Error(`Invalid requests window: ${JSON.stringify(window)}`)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: verified in WINDOWS set above.
  return normalized as MagpieRequestWindow
}

export function clampMagpieRequestsLimit(limit: number | undefined): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) {
    return DEFAULT_LIMIT
  }
  return Math.min(200, Math.max(1, Math.floor(limit)))
}

function assertAccountFilter(account: string): string {
  const value = account.trim()
  if (
    value.length === 0 ||
    value.length > 128 ||
    value.startsWith('-') ||
    CONTROL_OR_NEWLINE.test(value)
  ) {
    throw new Error(`Invalid account filter: ${JSON.stringify(account)}`)
  }
  return value
}

/** RFC-4180 CSV parser handling quoted commas, escaped quotes, and multiline quoted cells. */
function parseCsvRows(csv: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < csv.length; i += 1) {
    const ch = csv[i]
    if (inQuotes) {
      if (ch === '"') {
        if (csv[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r') {
      if (csv[i + 1] === '\n') {
        i += 1
      }
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

function asNumber(raw: string | undefined, fallback: number): number {
  if (!raw || raw.trim().length === 0) {
    return fallback
  }
  const n = Number(raw)
  return Number.isFinite(n) ? n : fallback
}

function asNullableNumber(raw: string | undefined): number | null {
  if (!raw || raw.trim().length === 0) {
    return null
  }
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

function asOptionalString(raw: string | undefined): string | null {
  if (!raw) {
    return null
  }
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function parseMagpieUsageCsv(csv: string, limit = DEFAULT_LIMIT): MagpieRequestEntry[] {
  const clampedLimit = clampMagpieRequestsLimit(limit)
  const rows = parseCsvRows(csv)
  if (rows.length < 2) {
    return []
  }
  const header = rows[0].map((col) => col.trim())
  const indexOf = new Map<string, number>()
  for (let i = 0; i < header.length; i += 1) {
    indexOf.set(header[i], i)
  }
  const timeIdx = indexOf.get('time')
  if (timeIdx === undefined) {
    return []
  }

  const read = (cells: string[], name: string): string | undefined => {
    const idx = indexOf.get(name)
    return idx !== undefined ? cells[idx] : undefined
  }

  const entries: MagpieRequestEntry[] = []
  for (let i = 1; i < rows.length && entries.length < clampedLimit; i += 1) {
    const cells = rows[i]
    if (cells.length === 1 && cells[0].trim().length === 0) {
      continue
    }
    const time = asOptionalString(cells[timeIdx])
    if (!time) {
      continue
    }
    const rawErr = asOptionalString(read(cells, 'error_message'))
    const rawAccount =
      asOptionalString(read(cells, 'provider_account')) ??
      asOptionalString(read(cells, 'session_account'))
    entries.push({
      time,
      agent: asOptionalString(read(cells, 'agent')),
      requestedModel: asOptionalString(read(cells, 'requested_model')),
      provider: asOptionalString(read(cells, 'provider')),
      model: asOptionalString(read(cells, 'model')),
      servedModel: asOptionalString(read(cells, 'served_model')),
      effort: asOptionalString(read(cells, 'effort')),
      inputTokens: asNumber(read(cells, 'input_tokens'), 0),
      outputTokens: asNumber(read(cells, 'output_tokens'), 0),
      cacheReadTokens: asNumber(read(cells, 'cache_read_tokens'), 0),
      cacheWriteTokens: asNumber(read(cells, 'cache_write_tokens'), 0),
      reasoningTokens: asNumber(read(cells, 'reasoning_tokens'), 0),
      costUsd: asNullableNumber(read(cells, 'cost_usd')),
      durationMs: asNullableNumber(read(cells, 'duration_ms')),
      ttftMs: asNullableNumber(read(cells, 'ttft_ms')),
      status: asNullableNumber(read(cells, 'status')),
      error: read(cells, 'error')?.trim().toLowerCase() === 'true',
      errorMessage: rawErr ? redactMagpieSecrets(rawErr) : null,
      account: rawAccount ? redactMagpieSecrets(rawAccount) : null,
      tries: asNullableNumber(read(cells, 'tries'))
    })
  }
  return entries
}

export async function listMagpieRequests(
  params: {
    window?: MagpieRequestWindow
    limit?: number
    provider?: string
    account?: string
  } = {},
  options: MagpieRequestsOptions = {}
): Promise<{ window: MagpieRequestWindow; requests: MagpieRequestEntry[] }> {
  const window = normalizeMagpieRequestWindow(params.window)
  const limit = clampMagpieRequestsLimit(params.limit)
  const args = ['usage', '--csv', '--last', window]
  if (params.provider !== undefined && params.provider.trim().length > 0) {
    args.push('--provider', assertMagpieProviderId(params.provider))
  }
  if (params.account !== undefined && params.account.trim().length > 0) {
    args.push('--account', assertAccountFilter(params.account))
  }
  const csv = await runMagpieCli(args, {
    ...options,
    timeoutMs: options.timeoutMs ?? REQUESTS_TIMEOUT_MS,
    maxOutputBytes: options.maxOutputBytes ?? REQUESTS_MAX_OUTPUT_BYTES
  })
  return {
    window,
    requests: parseMagpieUsageCsv(csv, limit)
  }
}
