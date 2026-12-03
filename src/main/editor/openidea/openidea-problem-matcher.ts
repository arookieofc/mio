import { RE2JS } from 're2js'
import { isAbsolute, resolve } from 'node:path'
import { asRecord } from '../../../shared/workspace-setup/setup-script-import-parsers'
import { relativePathInsideRoot } from '../../../shared/file-access/cross-platform-path'
import type { WorkspaceProblem } from '../../../shared/rpc-contract/editor/openidea-problems'
import { expandWorkspaceString, workspaceVariables } from './openidea-workspace-configuration'

type Problem = Omit<WorkspaceProblem, 'index'>
type Pattern = Record<string, unknown>
const tsc = {
  owner: 'typescript',
  source: 'tsc',
  pattern: {
    regexp: String.raw`^(.+?)(?:\((\d+),(\d+)\)|:(\d+):(\d+))\s*[-:]?\s*(error|warning|info)\s+(TS\d+):\s*(.+)$`,
    file: 1,
    line: 2,
    column: 3,
    severity: 6,
    code: 7,
    message: 8
  }
}
const gcc = {
  source: 'gcc',
  pattern: {
    regexp: String.raw`^(.+?):(\d+)(?::(\d+))?:\s*(fatal error|error|warning|note):\s*(.+)$`,
    file: 1,
    line: 2,
    column: 3,
    severity: 4,
    message: 5
  }
}
const presets: Record<string, Pattern> = {
  $tsc: tsc,
  '$tsc-watch': {
    ...tsc,
    background: {
      activeOnStart: true,
      beginsPattern:
        '(?i)(starting compilation in watch mode|file change detected.*starting incremental compilation)',
      endsPattern:
        '(?i)(found [0-9]+ errors?\\. watching for file changes|compilation complete\\. watching for file changes)'
    }
  },
  $gcc: gcc,
  $go: {
    source: 'go',
    pattern: {
      regexp: String.raw`^(.+?):(\d+)(?::(\d+))?:\s+(.+)$`,
      file: 1,
      line: 2,
      column: 3,
      message: 4
    }
  },
  $msCompile: {
    source: 'msCompile',
    pattern: {
      regexp: String.raw`^\s*(.+?)\((\d+)(?:,(\d+))?\)\s*:\s*(fatal error|error|warning)\s+([^ :]+)\s*:\s*(.+)$`,
      file: 1,
      line: 2,
      column: 3,
      severity: 4,
      code: 5,
      message: 6
    }
  }
}
function regex(value: unknown) {
  if (typeof value !== 'string' || !value || value.length > 4096) {
    throw new Error('Expected a problem matcher regexp of 1 to 4096 characters')
  }
  return RE2JS.compile(value)
}
function level(value: string | null): Problem['severity'] {
  switch ((value ?? 'error').toLowerCase()) {
    case 'warning':
    case 'warn':
    case 'w':
      return 'warning'
    case 'info':
    case 'information':
    case 'note':
    case 'i':
      return 'info'
    case 'hint':
      return 'hint'
    default:
      return 'error'
  }
}
function compile(raw: unknown, root: string, cwd: string, file?: string) {
  const record = asRecord(raw)
  const base = typeof raw === 'string' ? raw : record?.base
  const preset =
    typeof base === 'string' && Object.hasOwn(presets, base) ? presets[base] : undefined
  if (base !== undefined && !preset) {
    throw new Error(`Unknown problem matcher: ${String(base)}`)
  }
  const spec: Pattern = { ...preset, ...record }
  const pattern = asRecord(spec.pattern)
  if (!pattern) {
    throw new Error('Expected a single-line problem matcher pattern')
  }
  if (spec.applyTo && spec.applyTo !== 'allDocuments') {
    throw new Error('Only allDocuments problem matchers are supported')
  }
  const expression = regex(pattern.regexp)
  function capture(name: string, required = false) {
    const group = pattern?.[name]
    if (group === undefined && !required) {
      return 0
    }
    if (
      typeof group !== 'number' ||
      !Number.isInteger(group) ||
      group < 1 ||
      group > expression.groupCount()
    ) {
      throw new Error(`Invalid problem matcher group: ${name}`)
    }
    return group
  }
  const fileGroup = capture('file', true),
    lineGroup = capture('line', true),
    columnGroup = capture('column'),
    severityGroup = capture('severity'),
    messageGroup = capture('message', true),
    codeGroup = capture('code')
  const location = spec.fileLocation ?? 'autoDetect'
  const [mode, folder] = Array.isArray(location) ? location : [location]
  if (
    !['autoDetect', 'relative', 'absolute'].includes(mode) ||
    (folder !== undefined && typeof folder !== 'string')
  ) {
    throw new Error('Unsupported problem matcher fileLocation')
  }
  const directory = folder
    ? resolve(root, expandWorkspaceString(folder, workspaceVariables(root, file)))
    : mode === 'relative'
      ? root
      : cwd
  const background = asRecord(spec.background)
  const watch = background
    ? {
        active: background.activeOnStart === true,
        begin: regex(asRecord(background.beginsPattern)?.regexp ?? background.beginsPattern),
        end: regex(asRecord(background.endsPattern)?.regexp ?? background.endsPattern)
      }
    : undefined
  const source =
    typeof spec.source === 'string'
      ? spec.source
      : typeof spec.owner === 'string'
        ? spec.owner
        : null
  const tscFormat = pattern === tsc.pattern
  return {
    watch,
    parse(text: string): Problem | null {
      const match = expression.matcher(text)
      if (!match.find()) {
        return null
      }
      const path = match.group(fileGroup)
      if (
        !path ||
        path.includes('\0') ||
        (mode === 'absolute' && !isAbsolute(path)) ||
        (mode === 'relative' && isAbsolute(path))
      ) {
        return null
      }
      const relativePath = relativePathInsideRoot(root, resolve(directory, path))
      const line = Number(match.group(lineGroup) ?? (tscFormat ? match.group(4) : null))
      const column = Number(
        (columnGroup ? match.group(columnGroup) : null) ?? (tscFormat ? match.group(5) : null) ?? 1
      )
      if (
        !relativePath ||
        !Number.isSafeInteger(line) ||
        line < 1 ||
        !Number.isSafeInteger(column) ||
        column < 1
      ) {
        return null
      }
      return {
        relativePath,
        line,
        column,
        message: (match.group(messageGroup) ?? '').slice(0, 2048),
        code: codeGroup ? (match.group(codeGroup)?.slice(0, 128) ?? null) : null,
        source: source?.slice(0, 128) ?? null,
        severity: level(
          (severityGroup ? match.group(severityGroup) : null) ??
            (typeof spec.severity === 'string' ? spec.severity : null)
        )
      }
    }
  }
}

export type TaskMatcher = ReturnType<typeof compile>
export function compileProblemMatchers(value: unknown, root: string, cwd: string, file?: string) {
  const matchers: TaskMatcher[] = [],
    warnings: string[] = []
  const specs = Array.isArray(value) ? value : value ? [value] : []
  if (specs.length > 16) {
    throw new Error('A task supports up to 16 problem matchers')
  }
  for (const entry of specs) {
    try {
      matchers.push(compile(entry, root, cwd, file))
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : String(error))
    }
  }
  return { matchers, warnings }
}
