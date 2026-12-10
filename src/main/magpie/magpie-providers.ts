import type { MagpieProviderSummary } from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'
import { looksLikeKeyMaterial, redactMagpieSecrets } from './magpie-secret-redaction'

export type MagpieProvidersOptions = MagpieCliOptions

const PROVIDERS_TIMEOUT_MS = 30000
const ON_GLYPH = '●'
const OFF_GLYPH = '○'
const CUSTOM_SUFFIX = /\s+custom$/
const MODELS_PATTERN = /(?:(\d+)\s+of\s+)?(\d+)\s+models?/
const FETCHED_PATTERN = /fetched\s+(\S+)\s+ago/
const ACTIVE_AGENTS_GLYPH = '←'

function parseColumns(line: string): string[] {
  return line
    .split(/\s{2,}/)
    .map((column) => column.trim())
    .filter((column) => column.length > 0)
}

function parseIdentity(status: string): string | null {
  const trimmed = status.trim()
  if (trimmed.length === 0) {
    return null
  }
  const signedIn = /^signed in as\s+(.+)$/i.exec(trimmed)
  if (!signedIn) {
    // Bare key-looking statuses mean an API-key sign-in; never surface the fragment.
    return looksLikeKeyMaterial(trimmed) ? 'API key' : null
  }
  const identity = redactMagpieSecrets(signedIn[1].trim())
  if (/^api key\b/i.test(identity)) {
    return 'API key'
  }
  if (looksLikeKeyMaterial(identity)) {
    return null
  }
  return identity
}

function parseProviderLine(line: string): MagpieProviderSummary | null {
  const glyphIndex = (() => {
    const on = line.indexOf(`${ON_GLYPH} `)
    const off = line.indexOf(`${OFF_GLYPH} `)
    if (on === -1) {
      return off
    }
    if (off === -1) {
      return on
    }
    return Math.min(on, off)
  })()
  if (glyphIndex === -1) {
    return null
  }
  const enabled = line[glyphIndex] === ON_GLYPH
  const head = parseColumns(line.slice(0, glyphIndex))
  const rest = line.slice(glyphIndex + 1).trim()
  if (head.length < 2) {
    return null
  }
  const custom = CUSTOM_SUFFIX.test(head[0])
  const name = head[0].replace(CUSTOM_SUFFIX, '').trim()
  const id = head[1]
  if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    return null
  }
  const host = head.length > 2 && head[2] !== '' ? head[2] : null

  const modelsMatch = MODELS_PATTERN.exec(rest)
  const statusText = (modelsMatch ? rest.slice(0, modelsMatch.index) : rest).trim()
  const activeModels = modelsMatch?.[1] !== undefined ? Number(modelsMatch[1]) : null
  const totalModels = modelsMatch ? Number(modelsMatch[2]) : null

  const afterModels = modelsMatch ? rest.slice(modelsMatch.index + modelsMatch[0].length) : ''
  const tailColumns = parseColumns(afterModels)
  const fetchedHint = tailColumns.length > 0 ? FETCHED_PATTERN.exec(tailColumns[0]) : null
  const activeAgents: string[] = []
  for (const column of tailColumns) {
    const arrowIndex = column.indexOf(ACTIVE_AGENTS_GLYPH)
    if (arrowIndex === -1) {
      continue
    }
    for (const agent of column.slice(arrowIndex + 1).split(',')) {
      const trimmed = agent.trim()
      if (trimmed.length > 0) {
        activeAgents.push(trimmed)
      }
    }
  }

  return {
    name,
    id,
    custom,
    host,
    signedInAs: enabled ? parseIdentity(statusText) : null,
    enabled,
    activeModels,
    totalModels,
    modelsFetchedAtHint: fetchedHint ? fetchedHint[1] : null,
    activeAgents
  }
}

export function parseMagpieProvidersList(output: string): MagpieProviderSummary[] {
  const plain = stripAnsiEscapeSequences(output)
  const providers: MagpieProviderSummary[] = []
  const seen = new Set<string>()
  for (const line of plain.split(/\r?\n/)) {
    if (line.trim().length === 0) {
      continue
    }
    const provider = parseProviderLine(line)
    if (!provider || seen.has(provider.id)) {
      continue
    }
    seen.add(provider.id)
    providers.push(provider)
  }
  return providers
}

export async function listMagpieProviders(
  options: MagpieProvidersOptions = {}
): Promise<MagpieProviderSummary[]> {
  const output = await runMagpieCli(['providers'], { ...options, timeoutMs: PROVIDERS_TIMEOUT_MS })
  return parseMagpieProvidersList(output)
}
