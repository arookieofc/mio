import type { MagpieRoutingGroup, MagpieRoutingGroupMember } from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'

export type MagpieGroupsOptions = MagpieCliOptions

const GROUP_ID_PATTERN = /^(?:group|auto)\/\S+$/
const MEMBER_NOTE_PATTERN = /\s*\(([^()]*)\)\s*$/

function parseColumns(line: string): string[] {
  return line
    .trim()
    .split(/\s{2,}/)
    .map((column) => column.trim())
    .filter((column) => column.length > 0)
}

function parseMeta(column: string | undefined): {
  strategy: string | null
  rules: number | null
  noMemberReady: boolean
} {
  const text = column ?? ''
  const strategy =
    text
      .split(/\s+/)
      .find((token) => token.length > 0)
      ?.toLowerCase() ?? null
  const rulesMatch = /\b(\d+)\s+rules?\b/.exec(text)
  return {
    strategy: strategy && /^[a-z][a-z0-9-]*$/.test(strategy) ? strategy : null,
    rules: rulesMatch ? Number(rulesMatch[1]) : null,
    noMemberReady: /\bno member ready\b/i.test(text)
  }
}

function parseMember(segment: string, activeAgents: Set<string>): MagpieRoutingGroupMember | null {
  const arrows = segment.split('\u2190')
  const head = arrows[0].trim()
  if (head.length === 0) {
    return null
  }
  for (const agentText of arrows.slice(1)) {
    for (const agent of agentText.split(',')) {
      const name = agent.trim()
      if (name.length > 0) {
        activeAgents.add(name)
      }
    }
  }
  const noteMatch = MEMBER_NOTE_PATTERN.exec(head)
  const note = noteMatch?.[1]?.trim() || null
  const id = (noteMatch ? head.slice(0, noteMatch.index) : head).trim()
  if (id.length === 0) {
    return null
  }
  return {
    id,
    note,
    available: note === null || !/\bnot served\b/i.test(note)
  }
}

function parseGroupLine(line: string): MagpieRoutingGroup | null {
  const columns = parseColumns(line)
  if (columns.length < 4) {
    return null
  }
  const [name, id, metaColumn] = columns
  if (!GROUP_ID_PATTERN.test(id)) {
    return null
  }
  const meta = parseMeta(metaColumn)
  const membersColumn = columns.slice(3).join('  ')
  const activeAgents = new Set<string>()
  const members = membersColumn
    .split(/\u00B7|\u2192/)
    .map((segment) => parseMember(segment, activeAgents))
    .filter((member): member is MagpieRoutingGroupMember => member !== null)
  const readyMembers = meta.noMemberReady ? 0 : members.filter((member) => member.available).length
  return {
    name,
    id,
    strategy: meta.strategy,
    rules: meta.rules,
    readyMembers,
    totalMembers: members.length,
    members,
    activeAgents: [...activeAgents]
  }
}

export function parseMagpieGroupsList(output: string): MagpieRoutingGroup[] {
  const plain = stripAnsiEscapeSequences(output)
  const groups: MagpieRoutingGroup[] = []
  const seen = new Set<string>()
  for (const line of plain.split(/\r?\n/)) {
    if (line.trim().length === 0) {
      continue
    }
    const group = parseGroupLine(line)
    if (!group || seen.has(group.id)) {
      continue
    }
    seen.add(group.id)
    groups.push(group)
  }
  return groups
}

export function parseMagpieHiddenGroupIds(output: string): string[] {
  const plain = stripAnsiEscapeSequences(output)
  const hidden: string[] = []
  const seen = new Set<string>()
  for (const rawLine of plain.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    const match = /^removed:\s*(.+)$/i.exec(trimmed)
    if (!match) {
      continue
    }
    const listText = match[1].split('\u00B7')[0] ?? ''
    for (const part of listText.split(',')) {
      const id = part.trim()
      if (/^[a-zA-Z0-9][a-zA-Z0-9./_-]{0,127}$/.test(id) && !seen.has(id)) {
        seen.add(id)
        hidden.push(id)
      }
    }
  }
  return hidden
}

export async function listMagpieGroups(
  options: MagpieGroupsOptions = {}
): Promise<MagpieRoutingGroup[]> {
  const output = await runMagpieCli(['groups'], options)
  return parseMagpieGroupsList(output)
}

export async function listMagpieGroupsWithHidden(
  options: MagpieGroupsOptions = {}
): Promise<{ groups: MagpieRoutingGroup[]; hiddenGroupIds: string[] }> {
  const output = await runMagpieCli(['groups'], options)
  return {
    groups: parseMagpieGroupsList(output),
    hiddenGroupIds: parseMagpieHiddenGroupIds(output)
  }
}

export async function syncMagpieCatalog(options: MagpieGroupsOptions = {}): Promise<string> {
  const output = await runMagpieCli(['sync'], { ...options, timeoutMs: 60000 })
  return output.trim()
}
