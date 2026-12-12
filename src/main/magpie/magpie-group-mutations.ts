import {
  MAGPIE_GROUP_ROUTING_STRATEGIES,
  MAGPIE_GROUP_STAYS_MODES,
  type MagpieGroupRoutingStrategy,
  type MagpieGroupStaysMode,
  type MagpieRoutingGroupDetail,
  type MagpieRoutingGroupMember,
  type MagpieRoutingGroupRule
} from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'

export type MagpieGroupMutationsOptions = MagpieCliOptions

const GROUP_ID_PATTERN = /^(?:(?:group|auto)\/)?[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/
const FULL_GROUP_ID_PATTERN = /^(?:group|auto)\/\S+$/
const CONTROL_CHARS = /\p{Cc}/u
const WHITESPACE_OR_CONTROL = /[\s\p{Cc}]/u
const STRATEGIES = new Set<string>(MAGPIE_GROUP_ROUTING_STRATEGIES)
const STAYS_MODES = new Set<string>(MAGPIE_GROUP_STAYS_MODES)

export function assertMagpieGroupId(id: string): string {
  const value = id.trim()
  if (!GROUP_ID_PATTERN.test(value) || value.startsWith('-')) {
    throw new Error(`Invalid routing group id: ${JSON.stringify(id)}`)
  }
  return value
}

export function assertMagpieGroupName(name: string): string {
  const value = name.trim()
  if (
    value.length === 0 ||
    value.length > 64 ||
    value.startsWith('-') ||
    CONTROL_CHARS.test(value)
  ) {
    throw new Error(`Invalid routing group name: ${JSON.stringify(name)}`)
  }
  return value
}

export function assertMagpieGroupStrategy(strategy: string): MagpieGroupRoutingStrategy {
  const value = strategy.trim().toLowerCase()
  if (!STRATEGIES.has(value)) {
    throw new Error(`Invalid routing strategy: ${JSON.stringify(strategy)}`)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: verified in STRATEGIES set above.
  return value as MagpieGroupRoutingStrategy
}

export function assertMagpieGroupStays(stays: string): MagpieGroupStaysMode {
  const value = stays.trim().toLowerCase()
  if (!STAYS_MODES.has(value)) {
    throw new Error(`Invalid stays mode: ${JSON.stringify(stays)}`)
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: verified in STAYS_MODES set above.
  return value as MagpieGroupStaysMode
}

export function assertMagpieGroupMemberSpec(spec: string): string {
  const value = spec.trim()
  if (
    value.length === 0 ||
    value.length > 160 ||
    value.startsWith('-') ||
    value.includes(',') ||
    WHITESPACE_OR_CONTROL.test(value)
  ) {
    throw new Error(`Invalid group model member: ${JSON.stringify(spec)}`)
  }
  return value
}

function assertGroupMembers(models: string[]): string[] {
  if (models.length === 0) {
    throw new Error('At least one member model is required.')
  }
  return models.map(assertMagpieGroupMemberSpec)
}

function parseColumns(line: string): string[] {
  return line
    .trim()
    .split(/\s{2,}/)
    .map((column) => column.trim())
    .filter((column) => column.length > 0)
}

function parseDetailMember(body: string): MagpieRoutingGroupMember | null {
  const cols = parseColumns(body)
  if (cols.length === 0) {
    return null
  }
  const id = cols[0]
  const note = cols.slice(1).join(' \u00B7 ') || null
  return {
    id,
    note,
    available: note === null || !/\bnot served\b/i.test(note)
  }
}

export function parseMagpieGroupDetail(output: string): MagpieRoutingGroupDetail {
  const plain = stripAnsiEscapeSequences(output)
  let name = ''
  let id = ''
  let strategy: string | null = null
  let stays: string | null = null
  let note: string | null = null
  let classifier: string | null = null
  const members: MagpieRoutingGroupMember[] = []
  const rules: MagpieRoutingGroupRule[] = []
  let section: 'models' | 'rules' | null = null

  for (const rawLine of plain.split(/\r?\n/)) {
    const trimmed = rawLine.trim()
    if (trimmed.length === 0) {
      continue
    }
    if (id.length === 0) {
      const headerCols = parseColumns(trimmed)
      if (headerCols.length >= 2 && FULL_GROUP_ID_PATTERN.test(headerCols[1])) {
        name = headerCols[0]
        id = headerCols[1]
        continue
      }
    }
    const fieldMatch = /^(note|routing|stays|models|rules|classifier)\s+(.+)$/i.exec(trimmed)
    if (fieldMatch) {
      const key = fieldMatch[1].toLowerCase()
      const value = fieldMatch[2].trim()
      section = key === 'models' || key === 'rules' ? key : null
      if (key === 'note') {
        note = value
      } else if (key === 'routing') {
        strategy = value.split(/\s+/)[0]?.toLowerCase() ?? null
      } else if (key === 'stays') {
        stays = value.split(/\s+/)[0]?.toLowerCase() ?? null
      } else if (key === 'classifier') {
        classifier = parseColumns(value)[0] ?? null
      } else if (key === 'models') {
        const entry = /^\d+\s+(.+)$/.exec(value)
        const parsed = entry ? parseDetailMember(entry[1]) : null
        if (parsed) {
          members.push(parsed)
        }
      } else if (key === 'rules') {
        const entry = /^(\d+)\s+(.+)$/.exec(value)
        if (entry) {
          rules.push({ index: Number(entry[1]), summary: entry[2].trim() })
        }
      }
      continue
    }

    const numbered = /^(\d+)\s+(.+)$/.exec(trimmed)
    if (numbered && section === 'models') {
      const parsed = parseDetailMember(numbered[2])
      if (parsed) {
        members.push(parsed)
      }
    } else if (numbered && section === 'rules') {
      rules.push({ index: Number(numbered[1]), summary: numbered[2].trim() })
    }
  }

  if (id.length === 0) {
    throw new Error('Could not parse routing group detail from Magpie CLI output.')
  }
  return { name, id, strategy, stays, note, classifier, members, rules }
}

export async function getMagpieGroupDetail(
  id: string,
  options: MagpieGroupMutationsOptions = {}
): Promise<MagpieRoutingGroupDetail> {
  const safeId = assertMagpieGroupId(id)
  const output = await runMagpieCli(['group', safeId], options)
  return parseMagpieGroupDetail(output)
}

export async function addMagpieGroup(
  args: { name: string; models: string[]; routing?: string; stays?: string },
  options: MagpieGroupMutationsOptions = {}
): Promise<void> {
  const safeName = assertMagpieGroupName(args.name)
  const safeModels = assertGroupMembers(args.models)
  const cliArgs = ['group', 'add', safeName, `models=${safeModels.join(',')}`]
  if (args.routing !== undefined) {
    cliArgs.push(`routing=${assertMagpieGroupStrategy(args.routing)}`)
  }
  if (args.stays !== undefined) {
    cliArgs.push(`stays=${assertMagpieGroupStays(args.stays)}`)
  }
  await runMagpieCli(cliArgs, options)
}

export async function updateMagpieGroup(
  args: {
    id: string
    name?: string
    models?: string[]
    routing?: string
    stays?: string
    note?: string
    pick?: string
  },
  options: MagpieGroupMutationsOptions = {}
): Promise<void> {
  const safeId = assertMagpieGroupId(args.id)
  const kv: string[] = []
  if (args.name !== undefined) {
    kv.push(`name=${assertMagpieGroupName(args.name)}`)
  }
  if (args.models !== undefined) {
    kv.push(`models=${assertGroupMembers(args.models).join(',')}`)
  }
  if (args.routing !== undefined) {
    kv.push(`routing=${assertMagpieGroupStrategy(args.routing)}`)
  }
  if (args.stays !== undefined) {
    kv.push(`stays=${assertMagpieGroupStays(args.stays)}`)
  }
  if (args.note !== undefined) {
    const noteText = args.note.trim()
    if (CONTROL_CHARS.test(noteText) || noteText.length > 256) {
      throw new Error('Invalid group note.')
    }
    kv.push(`note=${noteText}`)
  }
  if (args.pick !== undefined) {
    kv.push(`pick=${assertMagpieGroupMemberSpec(args.pick)}`)
  }
  if (kv.length === 0) {
    throw new Error('No routing group updates were provided.')
  }
  await runMagpieCli(['group', 'set', safeId, ...kv], options)
}

export async function deleteMagpieGroup(
  id: string,
  options: MagpieGroupMutationsOptions = {}
): Promise<void> {
  const safeId = assertMagpieGroupId(id)
  await runMagpieCli(['group', 'rm', safeId], options)
}

export async function restoreMagpieGroup(
  id: string,
  options: MagpieGroupMutationsOptions = {}
): Promise<void> {
  const safeId = assertMagpieGroupId(id)
  await runMagpieCli(['group', 'restore', safeId], options)
}
