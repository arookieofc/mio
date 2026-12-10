import { runProcess } from '@mio/process-host'
import type { ProcessResult } from '@mio/process-host/process-spec'
import type { MagpieAgentSummary } from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { findMagpieBinary } from './magpie-discovery'

const CLI_TIMEOUT_MS = 15000

export type MagpieCliRunResult = {
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
}

export type MagpieAgentsOptions = {
  binaryPath?: string
  findBinaryImpl?: () => Promise<string | null>
  runImpl?: (program: string, args: string[]) => Promise<MagpieCliRunResult>
}

async function defaultRunImpl(program: string, args: string[]): Promise<MagpieCliRunResult> {
  const result: ProcessResult = await runProcess({
    program,
    args,
    timeoutMs: CLI_TIMEOUT_MS,
    maxOutputBytes: 256 * 1024
  })
  return {
    code: result.code,
    stdout: result.stdout,
    stderr: result.stderr,
    timedOut: result.timedOut
  }
}

async function runMagpieCli(args: string[], options: MagpieAgentsOptions): Promise<string> {
  const binary = options.binaryPath ?? (await (options.findBinaryImpl ?? findMagpieBinary)())
  if (!binary) {
    throw new Error('Magpie CLI executable was not found on this machine.')
  }
  const run = options.runImpl ?? defaultRunImpl
  const result = await run(binary, args)
  if (result.timedOut) {
    throw new Error(`Magpie CLI timed out while running: magpie ${args.join(' ')}`)
  }
  const stdout = stripAnsiEscapeSequences(result.stdout)
  const stderr = stripAnsiEscapeSequences(result.stderr).trim()
  if (result.code !== 0) {
    const detail = stderr || stdout.trim()
    throw new Error(
      detail ? `magpie ${args.join(' ')} failed: ${detail}` : `magpie exited ${result.code}`
    )
  }
  return stdout
}

function parseColumns(line: string): string[] {
  return line
    .trim()
    .split(/\s{2,}/)
    .map((column) => column.trim())
    .filter((column) => column.length > 0)
}

function splitFields(segment: string): string[] {
  return segment
    .split('·')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
}

function readEffort(parts: string[]): string | null {
  for (const part of parts) {
    const match = /^(?:effort|thinking)\s+(.+)$/.exec(part)
    if (match) {
      const value = match[1].trim()
      return value === '—' ? null : value
    }
  }
  return null
}

function normalizeModel(raw: string | undefined): string | null {
  if (!raw) {
    return null
  }
  const value = raw.trim()
  if (value === '—' || value === '-') {
    return null
  }
  return value
}

export function parseMagpieAgentsList(output: string): MagpieAgentSummary[] {
  const plain = stripAnsiEscapeSequences(output)
  const agents: MagpieAgentSummary[] = []
  const seen = new Set<string>()
  for (const line of plain.split(/\r?\n/)) {
    if (line.trim().length === 0) {
      continue
    }
    const columns = parseColumns(line)
    if (columns.length < 2) {
      continue
    }
    const displayName = columns[0]
    const tail = columns.at(-1) ?? ''
    const hasConfigPath =
      tail.startsWith('~') || tail.startsWith('/') || /^[A-Za-z]:[\\/]/.test(tail)
    const configPath = hasConfigPath ? tail : null
    const infoEnd = hasConfigPath ? columns.length - 1 : columns.length
    const info = columns.slice(1, infoEnd).join('  ')
    if (/^magpie\s+\S+\s+add\b/.test(info.trim())) {
      continue
    }
    const parts = splitFields(info)
    const effort = readEffort(parts)
    const modelPart = parts.find((part) => !/^(?:effort|thinking)\s/.test(part))
    const model = normalizeModel(modelPart)
    // Slug-like bare ids are direct vendor models; magpie picks carry provider/, group/ or an alias.
    const looksDirect = model !== null && /^[a-z0-9][a-z0-9.-]*$/i.test(model)
    const connected =
      model !== null &&
      model !== 'default' &&
      !looksDirect &&
      !model.startsWith('CLI not found') &&
      !model.startsWith('not detected')
    if (seen.has(displayName)) {
      continue
    }
    seen.add(displayName)
    agents.push({
      agent: displayName,
      displayName,
      model,
      effort,
      configPath,
      connected
    })
  }
  return agents
}

const AGENT_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 .+_()]*(?:-[A-Za-z0-9 .+_()]*)*$/
const MODEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ./+_()]*(?:-[A-Za-z0-9 ./+_()]*)*$/
const EFFORT_VALUES = new Set(['minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'])

export function assertMagpieAgentName(agent: string): string {
  const value = agent.trim()
  if (
    value.length === 0 ||
    value.length > 64 ||
    value.startsWith('-') ||
    !AGENT_NAME_PATTERN.test(value)
  ) {
    throw new Error(`Invalid agent name: ${JSON.stringify(agent)}`)
  }
  return value
}

export function assertMagpieModelName(model: string): string {
  const value = model.trim()
  if (
    value.length === 0 ||
    value.length > 128 ||
    value.startsWith('-') ||
    !MODEL_PATTERN.test(value)
  ) {
    throw new Error(`Invalid model name: ${JSON.stringify(model)}`)
  }
  return value
}

export function assertMagpieEffortValue(effort: string): string {
  const value = effort.trim().toLowerCase()
  if (!EFFORT_VALUES.has(value)) {
    throw new Error(`Invalid effort value: ${JSON.stringify(effort)}`)
  }
  return value
}

export async function listMagpieAgents(
  options: MagpieAgentsOptions = {}
): Promise<MagpieAgentSummary[]> {
  const output = await runMagpieCli(['ls'], options)
  return parseMagpieAgentsList(output)
}

export async function setMagpieAgentModel(
  args: { agent: string; model: string; effort?: string },
  options: MagpieAgentsOptions = {}
): Promise<void> {
  const agent = assertMagpieAgentName(args.agent)
  const model = assertMagpieModelName(args.model)
  await runMagpieCli([agent, model], options)
  if (args.effort !== undefined) {
    const effort = assertMagpieEffortValue(args.effort)
    await runMagpieCli([agent, 'effort', effort], options)
  }
}

export async function disconnectMagpieAgent(
  agent: string,
  options: MagpieAgentsOptions = {}
): Promise<void> {
  const safeAgent = assertMagpieAgentName(agent)
  await runMagpieCli([safeAgent, 'disconnect'], options)
}
