import { isEcmaWhitespace } from '../../text/ecma-whitespace'
import {
  stripAnsiEscapeSequences,
  TERMINAL_CONTROL_CHARACTER_PATTERN
} from '../../terminal/protocol/escape/ansi-escape-sequences'

const LOW_SIGNAL_LINE_PATTERN =
  /^(?:npm\s+(?:warn|warning)\b.*(?:env|config)|npm\s+notice\b|husky\s+-\s+deprecated\b)/i

export const SOURCE_CONTROL_FAILURE_REPLY_INSTRUCTION =
  'Reply with the root cause, files changed, validation run, final git status, and anything left for the user.'

export function normalizeSourceControlFailure(raw: string, scanCodeUnits: number): string {
  return stripAnsiEscapeSequences(raw.slice(0, scanCodeUnits))
    .replace(/\r\n?/g, '\n')
    .replace(TERMINAL_CONTROL_CHARACTER_PATTERN, '')
    .trim()
}

export function getSourceControlFailureMeaningfulLines(
  raw: string,
  scanCodeUnits: number,
  hasSignal: (line: string) => boolean
): string[] {
  const normalized = normalizeSourceControlFailure(raw, scanCodeUnits)
  const lines: string[] = []
  let lineStart = 0
  for (let index = 0; index <= normalized.length; index += 1) {
    if (index < normalized.length && normalized.charCodeAt(index) !== 10) {
      continue
    }
    const line = normalized.slice(lineStart, index).trim()
    if (line.length > 0) {
      lines.push(line)
    }
    lineStart = index + 1
  }
  if (!lines.some(hasSignal)) {
    return lines
  }
  const filtered = lines.filter((line) => !LOW_SIGNAL_LINE_PATTERN.test(line))
  return filtered.length > 0 ? filtered : lines
}

function foldSourceControlFailureWhitespace(value: string): string {
  let result = ''
  let pendingSpace = false
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (isEcmaWhitespace(code)) {
      pendingSpace = result.length > 0
      continue
    }
    if (pendingSpace) {
      result += ' '
      pendingSpace = false
    }
    result += value[index]
  }
  return result
}

export function hasExpandedSourceControlFailureDetails(
  raw: string,
  summary: string,
  scanCodeUnits: number
): boolean {
  const normalizedRaw = normalizeSourceControlFailure(raw, scanCodeUnits)
  const normalizedSummary = normalizeSourceControlFailure(summary, scanCodeUnits)
  if (!normalizedRaw) {
    return false
  }
  if (raw.length > scanCodeUnits) {
    return true
  }
  return (
    foldSourceControlFailureWhitespace(normalizedRaw) !==
    foldSourceControlFailureWhitespace(normalizedSummary)
  )
}

export function truncateSourceControlFailurePromptText(value: string, limit: number): string {
  if (value.length <= limit) {
    return value
  }
  const omitted = value.length - limit
  const headLength = Math.floor(limit * 0.35)
  const tailLength = limit - headLength
  return [
    value.slice(0, headLength),
    `\n[...${omitted} characters omitted...]\n`,
    value.slice(value.length - tailLength)
  ].join('')
}

export function appendSourceControlFailureCustomInstruction(
  prompt: string,
  customInstruction: string
): string {
  const trimmedInstruction = customInstruction.trim()
  if (!trimmedInstruction) {
    return prompt
  }
  const customInstructionBlock = [
    '',
    'Additional user instruction for this fix:',
    trimmedInstruction,
    ''
  ].join('\n')
  if (!prompt.endsWith(SOURCE_CONTROL_FAILURE_REPLY_INSTRUCTION)) {
    return `${prompt}${customInstructionBlock}`
  }
  return `${prompt.slice(0, -SOURCE_CONTROL_FAILURE_REPLY_INSTRUCTION.length)}${customInstructionBlock}${SOURCE_CONTROL_FAILURE_REPLY_INSTRUCTION}`
}
