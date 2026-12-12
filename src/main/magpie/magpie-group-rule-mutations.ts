import type { MagpieGroupRuleAddInput } from '../../shared/magpie/magpie-types'
import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'
import { assertMagpieGroupId, assertMagpieGroupMemberSpec } from './magpie-group-mutations'

const CONTROL_CHARS = /\p{Cc}/u
const EFFORT_VALUES = new Set(['on', 'none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'])

function assertPositiveRuleIndex(index: number): number {
  if (!Number.isInteger(index) || index < 1) {
    throw new Error(`Invalid rule index: ${JSON.stringify(index)}`)
  }
  return index
}

function assertRuleEffort(effort: string, allowOn: boolean): string {
  const value = effort.trim().toLowerCase()
  if (!EFFORT_VALUES.has(value) || (!allowOn && value === 'on')) {
    throw new Error(`Invalid effort value: ${JSON.stringify(effort)}`)
  }
  return value
}

function assertSimpleToken(value: string, label: string, pattern: RegExp): string {
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > 64 || !pattern.test(trimmed)) {
    throw new Error(`Invalid ${label}: ${JSON.stringify(value)}`)
  }
  return trimmed
}

function assertSingleLineText(value: string, label: string, maxLen = 256): string {
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > maxLen || CONTROL_CHARS.test(trimmed)) {
    throw new Error(`Invalid ${label}: ${JSON.stringify(value)}`)
  }
  return trimmed
}

export async function addMagpieGroupRule(
  input: MagpieGroupRuleAddInput,
  options: MagpieCliOptions = {}
): Promise<void> {
  const safeGroupId = assertMagpieGroupId(input.groupId)
  if (input.useModels.length === 0) {
    throw new Error('At least one rule target model is required.')
  }
  const safeUseModels = input.useModels.map(assertMagpieGroupMemberSpec)
  const cliArgs = ['group', 'rule', 'add', safeGroupId, `use=${safeUseModels.join(',')}`]
  if (input.useEffort !== undefined && input.useEffort.trim().length > 0) {
    cliArgs.push(`use-effort=${assertRuleEffort(input.useEffort, false)}`)
  }
  if (input.tokens !== undefined && input.tokens.trim().length > 0) {
    cliArgs.push(`tokens=${assertSimpleToken(input.tokens, 'tokens', /^[0-9]+[km]?$/i)}`)
  }
  if (input.images === true) {
    cliArgs.push('images')
  }
  if (input.effort !== undefined && input.effort.trim().length > 0) {
    cliArgs.push(`effort=${assertRuleEffort(input.effort, true)}`)
  }
  if (input.agents && input.agents.length > 0) {
    const safeAgents = input.agents.map((a) =>
      assertSimpleToken(a, 'agent', /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,31}$/)
    )
    cliArgs.push(`agents=${safeAgents.join(',')}`)
  }
  if (input.intent !== undefined && input.intent.trim().length > 0) {
    cliArgs.push(`intent=${assertSingleLineText(input.intent, 'intent')}`)
  }
  if (input.compact === true) {
    cliArgs.push('compact')
  }
  if (input.time !== undefined && input.time.trim().length > 0) {
    cliArgs.push(`time=${assertSimpleToken(input.time, 'time', /^\d{2}:\d{2}-\d{2}:\d{2}$/)}`)
  }
  if (input.days !== undefined && input.days.trim().length > 0) {
    cliArgs.push(`days=${assertSimpleToken(input.days, 'days', /^[a-z,-]+$/i)}`)
  }
  if (input.tz !== undefined && input.tz.trim().length > 0) {
    cliArgs.push(`tz=${assertSimpleToken(input.tz, 'tz', /^[A-Za-z0-9_/+.-]+$/)}`)
  }
  await runMagpieCli(cliArgs, options)
}

export async function deleteMagpieGroupRule(
  groupId: string,
  index: number,
  options: MagpieCliOptions = {}
): Promise<void> {
  const safeGroupId = assertMagpieGroupId(groupId)
  const safeIndex = assertPositiveRuleIndex(index)
  await runMagpieCli(['group', 'rule', 'rm', safeGroupId, String(safeIndex)], options)
}

export async function moveMagpieGroupRule(
  groupId: string,
  from: number,
  to: number,
  options: MagpieCliOptions = {}
): Promise<void> {
  const safeGroupId = assertMagpieGroupId(groupId)
  const safeFrom = assertPositiveRuleIndex(from)
  const safeTo = assertPositiveRuleIndex(to)
  await runMagpieCli(
    ['group', 'rule', 'mv', safeGroupId, String(safeFrom), String(safeTo)],
    options
  )
}
