import type {
  MagpieAddProviderInput,
  MagpieProviderEndpointKind,
  MagpieProviderPreset,
  MagpieProviderTestResponse
} from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'
import { redactMagpieSecrets } from './magpie-secret-redaction'

export type MagpieProviderMutationsOptions = MagpieCliOptions

const PROVIDER_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/
const CONTROL_CHARS = /\p{Cc}/u
const WHITESPACE_OR_CONTROL = /[\s\p{Cc}]/u
const ENDPOINT_KINDS = new Set<MagpieProviderEndpointKind>([
  'url',
  'anthropic',
  'responses',
  'gemini'
])

export function assertMagpieProviderId(id: string): string {
  const value = id.trim()
  if (!PROVIDER_ID_PATTERN.test(value)) {
    throw new Error(`Invalid provider id: ${JSON.stringify(id)}`)
  }
  return value
}

export function assertMagpieProviderName(name: string): string {
  const value = name.trim()
  if (
    value.length === 0 ||
    value.length > 64 ||
    value.startsWith('-') ||
    CONTROL_CHARS.test(value)
  ) {
    throw new Error(`Invalid provider name: ${JSON.stringify(name)}`)
  }
  return value
}

export function assertMagpieProviderUrl(url: string): string {
  const value = url.trim()
  if (value.length === 0 || value.length > 512 || WHITESPACE_OR_CONTROL.test(value)) {
    throw new Error(`Invalid provider URL: ${JSON.stringify(url)}`)
  }
  let parsed: URL
  try {
    parsed = new URL(value)
  } catch {
    throw new Error(`Invalid provider URL: ${JSON.stringify(url)}`)
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Provider URL must use http or https: ${JSON.stringify(url)}`)
  }
  return value
}

export function assertMagpieProviderApiKey(key: string): string {
  const value = key.trim()
  if (value.length === 0 || value.length > 4096 || CONTROL_CHARS.test(value)) {
    throw new Error('Invalid provider API key.')
  }
  return value
}

export function assertMagpieProviderModelsList(models: string): string {
  const tokens = models
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
  if (tokens.length === 0) {
    throw new Error('Provider models list cannot be empty.')
  }
  for (const token of tokens) {
    if (token.length > 128 || token.startsWith('-') || WHITESPACE_OR_CONTROL.test(token)) {
      throw new Error(`Invalid provider model id: ${JSON.stringify(token)}`)
    }
  }
  return tokens.join(',')
}

export function slugifyMagpieProviderId(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return assertMagpieProviderId(slug)
}

function parseColumns(line: string): string[] {
  return line
    .trim()
    .split(/\s{2,}/)
    .map((column) => column.trim())
    .filter((column) => column.length > 0)
}

export function parseMagpiePresetsList(output: string): MagpieProviderPreset[] {
  const plain = stripAnsiEscapeSequences(output)
  const presets: MagpieProviderPreset[] = []
  const seen = new Set<string>()
  let currentSection = 'vendors'

  for (const rawLine of plain.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (trimmed.length === 0) {
      continue
    }
    const columns = parseColumns(trimmed)
    if (columns.length === 1) {
      currentSection = columns[0]
      continue
    }
    if (columns.length < 2) {
      continue
    }
    const name = columns[0]
    const id = columns[1]
    if (!PROVIDER_ID_PATTERN.test(id) || seen.has(id)) {
      continue
    }
    seen.add(id)
    const action = columns.slice(2).join('  ')
    presets.push({
      section: currentSection,
      name,
      id,
      added: /(?:\u2713|\u2714)?\s*added\b/i.test(action),
      requiresKey: /<key>/i.test(action)
    })
  }
  return presets
}

export async function listMagpiePresets(
  options: MagpieProviderMutationsOptions = {}
): Promise<MagpieProviderPreset[]> {
  const output = await runMagpieCli(['presets'], options)
  return parseMagpiePresetsList(output)
}

export async function addMagpieProvider(
  input: MagpieAddProviderInput,
  options: MagpieProviderMutationsOptions = {}
): Promise<void> {
  if (input.mode === 'preset') {
    const preset = assertMagpieProviderId(input.preset)
    const safeId =
      input.id !== undefined && input.id.trim().length > 0
        ? assertMagpieProviderId(input.id)
        : undefined
    const safeName =
      input.name !== undefined && input.name.trim().length > 0
        ? assertMagpieProviderName(input.name)
        : undefined
    const safeKey =
      input.apiKey !== undefined && input.apiKey.trim().length > 0
        ? assertMagpieProviderApiKey(input.apiKey)
        : undefined
    const args = ['provider', 'add', preset]
    if (safeKey !== undefined) {
      args.push('-')
    }
    if (safeId !== undefined) {
      args.push(`id=${safeId}`)
    }
    if (safeName !== undefined) {
      args.push(`name=${safeName}`)
    }
    await runMagpieCli(args, {
      ...options,
      timeoutMs: options.timeoutMs ?? 30000,
      ...(safeKey !== undefined ? { input: `${safeKey}\n` } : {})
    })
    return
  }

  if (!ENDPOINT_KINDS.has(input.endpointKind)) {
    throw new Error(`Invalid endpoint kind: ${JSON.stringify(input.endpointKind)}`)
  }
  const safeName = assertMagpieProviderName(input.name)
  const safeId =
    input.id !== undefined && input.id.trim().length > 0
      ? assertMagpieProviderId(input.id)
      : slugifyMagpieProviderId(safeName)
  const safeUrl = assertMagpieProviderUrl(input.url)
  const safeModels =
    input.models !== undefined && input.models.trim().length > 0
      ? assertMagpieProviderModelsList(input.models)
      : undefined
  const safeKey =
    input.apiKey !== undefined && input.apiKey.trim().length > 0
      ? assertMagpieProviderApiKey(input.apiKey)
      : undefined

  const args = ['provider', 'add', safeName, `id=${safeId}`, `${input.endpointKind}=${safeUrl}`]
  if (safeModels !== undefined) {
    args.push(`models=${safeModels}`)
  }
  await runMagpieCli(args, {
    ...options,
    timeoutMs: options.timeoutMs ?? 30000
  })
  if (safeKey !== undefined) {
    await runMagpieCli(['provider', 'key', safeId, '-'], {
      ...options,
      timeoutMs: options.timeoutMs ?? 30000,
      input: `${safeKey}\n`
    })
  }
}

export async function setMagpieProviderEnabled(
  id: string,
  enabled: boolean,
  options: MagpieProviderMutationsOptions = {}
): Promise<void> {
  const safeId = assertMagpieProviderId(id)
  await runMagpieCli(['provider', enabled ? 'on' : 'off', safeId], options)
}

export async function setMagpieProviderKey(
  id: string,
  apiKey: string,
  options: MagpieProviderMutationsOptions = {}
): Promise<void> {
  const safeId = assertMagpieProviderId(id)
  const safeKey = assertMagpieProviderApiKey(apiKey)
  await runMagpieCli(['provider', 'key', safeId, '-'], {
    ...options,
    input: `${safeKey}\n`
  })
}

export async function testMagpieProvider(
  id: string,
  options: MagpieProviderMutationsOptions = {}
): Promise<MagpieProviderTestResponse> {
  const safeId = assertMagpieProviderId(id)
  try {
    const stdout = await runMagpieCli(['provider', 'test', safeId], {
      ...options,
      timeoutMs: options.timeoutMs ?? 45000
    })
    return {
      id: safeId,
      ok: true,
      output: redactMagpieSecrets(stdout.trim()) || 'OK'
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause)
    return {
      id: safeId,
      ok: false,
      output: redactMagpieSecrets(message)
    }
  }
}

export async function removeMagpieProvider(
  id: string,
  options: MagpieProviderMutationsOptions = {}
): Promise<void> {
  const safeId = assertMagpieProviderId(id)
  await runMagpieCli(['provider', 'rm', safeId], options)
}
