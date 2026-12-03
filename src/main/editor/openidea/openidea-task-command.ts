import { typescriptTaskCommand } from './openidea-typescript-task'
import { stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { quotePowerShellLiteral } from '../../../shared/shell/launch/powershell-native-argument'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { asRecord } from '../../../shared/workspace-setup/setup-script-import-parsers'
import { canonicalProjectPath } from './openidea-project-path'
import { expandWorkspaceString, workspaceVariables } from './openidea-workspace-configuration'
import type { RunConfig } from './openidea-run-configs'

function shellInvocation(command: string) {
  if (process.platform === 'win32') {
    return {
      command: 'powershell.exe',
      args: [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `${command}\nif (!$?) { if ($LASTEXITCODE) { exit $LASTEXITCODE }; exit 1 }`
      ]
    }
  }
  return { command: '/bin/sh', args: ['-c', command] }
}

export async function taskProcessConfig(
  root: string,
  file: string | undefined,
  name: string,
  defaults: Record<string, unknown>,
  task: Record<string, unknown>
): Promise<RunConfig> {
  const variables = workspaceVariables(root, file)
  const expand = (value: unknown): string => {
    if (typeof value !== 'string' || value.includes('\0')) {
      throw new Error(`Expected a string in task: ${name}`)
    }
    return expandWorkspaceString(value, variables)
  }
  const base = asRecord(defaults.options),
    local = asRecord(task.options)
  const options = { ...base, ...local }
  const cwd = await canonicalProjectPath(
    root,
    expand(options.cwd ?? (task.type === 'npm' ? task.path : undefined) ?? '.'),
    true
  )
  const env = Object.fromEntries(
    Object.entries({ ...asRecord(base?.env), ...asRecord(local?.env) }).map(([k, v]) => [
      k,
      expand(v)
    ])
  )
  const kind = task.type ?? defaults.type ?? 'shell'
  const raw = task.command ?? defaults.command
  const rawArgs = task.args ?? defaults.args ?? []
  if (!Array.isArray(rawArgs)) {
    throw new Error(`Expected an argument list in task: ${name}`)
  }
  let args = rawArgs.map(expand)
  let command: string
  if (kind === 'typescript') {
    const invocation = await typescriptTaskCommand(
      root,
      expand(task.tsconfig ?? 'tsconfig.json'),
      task.option,
      args
    )
    command = invocation.command
    args = invocation.args
  } else if (kind === 'npm') {
    command = 'npm'
    args = ['run', expand(task.script), ...(args.length ? ['--', ...args] : [])]
  } else if (kind === 'process') {
    command = expand(raw)
    // An empty argv and a nontrivial command trigger shell inference in ide-run.
    if (!args.length && !/^[a-zA-Z0-9_./:+-]+$/.test(command)) {
      command = resolve(cwd, command)
      if (!(await stat(command)).isFile()) {
        throw new Error(`Expected a process executable: ${command}`)
      }
      const invocation = shellInvocation(
        process.platform === 'win32'
          ? `& ${quotePowerShellLiteral(command)}`
          : `exec ${quotePosixShell(command)}`
      )
      command = invocation.command
      args = invocation.args
    }
  } else if (kind === 'shell') {
    if (options.shell) {
      throw new Error(`Custom task shells are unsupported: ${name}`)
    }
    const windows = process.platform === 'win32'
    const quote = windows ? quotePowerShellLiteral : quotePosixShell
    command = expand(raw)
    if (!command.trim()) {
      throw new Error(`Missing command in task: ${name}`)
    }
    if (args.length || (typeof raw === 'string' && raw.includes('${'))) {
      const executable = (windows ? '& ' : '') + quote(command)
      command = [executable, ...args.map(quote)].join(' ')
    }
    const invocation = shellInvocation(command)
    command = invocation.command
    args = invocation.args
  } else {
    throw new Error(`Unsupported workspace task type: ${String(kind)}`)
  }
  if (!command.trim()) {
    throw new Error(`Missing command in task: ${name}`)
  }
  return {
    id: `vscode-task:${name}`,
    name,
    kind,
    command,
    args,
    cwd,
    env,
    isTest: false,
    detected: false,
    debugAdapter: null
  }
}
