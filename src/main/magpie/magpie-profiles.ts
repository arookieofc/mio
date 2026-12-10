import type { MagpieProfileSummary } from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'

export type MagpieProfilesOptions = MagpieCliOptions

const PROFILE_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/

export function assertMagpieProfileName(name: string): string {
  const value = name.trim()
  if (!PROFILE_NAME_PATTERN.test(value)) {
    throw new Error(`Invalid profile name: ${JSON.stringify(name)}`)
  }
  return value
}

function parseProfileAgents(
  summary: string
): Pick<MagpieProfileSummary, 'agents' | 'extraAgents' | 'libraryServers'> {
  const agents: MagpieProfileSummary['agents'] = []
  let extraAgents = 0
  let libraryServers = 0
  for (const segment of summary.split('\u00B7')) {
    const part = segment.trim()
    if (part.length === 0) {
      continue
    }
    const library = /^\+\s*library:\s*(\d+)\s+servers?\b/i.exec(part)
    if (library) {
      libraryServers += Number(library[1])
      continue
    }
    const extra = /^\+\s*(\d+)\s+more\b/i.exec(part)
    if (extra) {
      extraAgents += Number(extra[1])
      continue
    }
    const space = part.search(/\s/)
    if (space <= 0) {
      continue
    }
    const agent = part.slice(0, space).trim()
    const model = part.slice(space + 1).trim()
    if (agent.length > 0 && model.length > 0) {
      agents.push({ agent, model })
    }
  }
  return { agents, extraAgents, libraryServers }
}

export function parseMagpieProfilesList(output: string): MagpieProfileSummary[] {
  const plain = stripAnsiEscapeSequences(output)
  if (/^\s*no profiles yet\b/i.test(plain)) {
    return []
  }
  const profiles: MagpieProfileSummary[] = []
  const seen = new Set<string>()
  for (const rawLine of plain.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line.length === 0) {
      continue
    }
    const withoutIcon = line.replace(/^[\u2713\u2714\u2022*+-]\s*/, '')
    const columns = withoutIcon
      .split(/\s{2,}/)
      .map((column) => column.trim())
      .filter((column) => column.length > 0)
    if (columns.length === 0) {
      continue
    }
    const name = columns[0]
    if (!PROFILE_NAME_PATTERN.test(name) || seen.has(name)) {
      continue
    }
    seen.add(name)
    const summary = columns.slice(1).join('  ')
    profiles.push({
      name,
      ...parseProfileAgents(summary),
      summary: summary.length > 0 ? summary : null
    })
  }
  return profiles
}

export async function listMagpieProfiles(
  options: MagpieProfilesOptions = {}
): Promise<MagpieProfileSummary[]> {
  const output = await runMagpieCli(['profiles'], options)
  return parseMagpieProfilesList(output)
}

export async function saveMagpieProfile(
  name: string,
  options: MagpieProfilesOptions = {}
): Promise<MagpieProfileSummary[]> {
  const safeName = assertMagpieProfileName(name)
  await runMagpieCli(['save', safeName], options)
  return listMagpieProfiles(options)
}

export async function applyMagpieProfileSnapshot(
  name: string,
  options: MagpieProfilesOptions = {}
): Promise<void> {
  const safeName = assertMagpieProfileName(name)
  await runMagpieCli(['use', safeName], options)
}

export async function deleteMagpieProfile(
  name: string,
  options: MagpieProfilesOptions = {}
): Promise<MagpieProfileSummary[]> {
  const safeName = assertMagpieProfileName(name)
  await runMagpieCli(['rm', safeName], options)
  return listMagpieProfiles(options)
}
