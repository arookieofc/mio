import { stat } from 'node:fs/promises'
import { win32 } from 'node:path'
import { isNiubashShell } from '../../shared/niubash-shell'
import { resolveNiubashPath } from '../niubash'
import { resolvePathEnvKey } from '../pty/environment/windows-path-segment-merge'

const CLAUDE_SHELL_VARIABLES = ['CLAUDE_CODE_GIT_BASH_PATH', 'CLAUDE_CODE_SHELL', 'SHELL']
const PROVIDER_SHELL_VARIABLES: ReadonlyMap<string, readonly string[]> = new Map([
  ['claude', CLAUDE_SHELL_VARIABLES],
  ['claude-agent-teams', CLAUDE_SHELL_VARIABLES],
  ['openclaude', CLAUDE_SHELL_VARIABLES],
  ['opencode', ['SHELL', 'OPENCODE_GIT_BASH_PATH']],
  ['opencode2', ['SHELL', 'OPENCODE_GIT_BASH_PATH']],
  ['kimi', ['KIMI_CLI_GIT_BASH_PATH']]
])

/** Use the installer alias only when both names identify the same executable. */
async function resolveNiubashBashAlias(env: NodeJS.ProcessEnv): Promise<string | null> {
  const niubash = await resolveNiubashPath({ env })
  if (!niubash) {
    return null
  }
  const executable = await stat(niubash, { bigint: true }).catch(() => null)
  if (!executable?.isFile() || executable.ino === 0n) {
    return null
  }
  const directory = win32.dirname(niubash)
  for (const alias of [
    win32.join(directory, 'bash.exe'),
    win32.join(directory, 'winuxcmd', 'usr', 'bin', 'bash.exe')
  ]) {
    const candidate = await stat(alias, { bigint: true }).catch(() => null)
    if (
      candidate?.isFile() &&
      candidate.dev === executable.dev &&
      candidate.ino === executable.ino
    ) {
      return alias
    }
  }
  return null
}

/** A child-only shell default. Providers with their own explicit selection retain it. */
export async function resolveWindowsAgentNiubashEnv(
  agent: string | undefined,
  env: NodeJS.ProcessEnv,
  configuredEnv?: Readonly<Record<string, string>>
): Promise<Record<string, string> | undefined> {
  if (process.platform !== 'win32' || !agent) {
    return undefined
  }
  const variables = PROVIDER_SHELL_VARIABLES.get(agent)
  const usesPath =
    (agent === 'mistral-vibe' || agent === 'qwen-code') &&
    !Object.keys(configuredEnv ?? {}).some((key) => key.toUpperCase() === 'PATH')
  if (!variables && !usesPath) {
    return undefined
  }
  const values = new Map(Object.entries(env).map(([key, value]) => [key.toUpperCase(), value]))
  const shell = values.get('SHELL')
  // An inherited niu.exe choice still needs the Bash alias for provider detection.
  const usesNiubash = shell !== undefined && isNiubashShell(shell)
  if (
    variables?.some((name) => values.has(name) && !(name === 'SHELL' && usesNiubash)) ||
    (agent === 'qwen-code' && values.has('MSYSTEM'))
  ) {
    return undefined
  }
  const bash = await resolveNiubashBashAlias(env)
  if (!bash) {
    return undefined
  }

  switch (agent) {
    case 'claude':
    case 'claude-agent-teams':
    case 'openclaude':
      return {
        CLAUDE_CODE_GIT_BASH_PATH: bash,
        CLAUDE_CODE_SHELL: bash,
        ...(values.has('CLAUDE_CODE_USE_POWERSHELL_TOOL')
          ? {}
          : { CLAUDE_CODE_USE_POWERSHELL_TOOL: '0' })
      }
    case 'opencode':
    case 'opencode2':
      return { SHELL: bash }
    case 'kimi':
      return { KIMI_CLI_GIT_BASH_PATH: bash }
    case 'mistral-vibe':
    case 'qwen-code': {
      const bin = win32.dirname(bash)
      const path = env[resolvePathEnvKey(env, 'win32')] ?? ''
      const remaining = path.split(win32.delimiter).filter((entry) => {
        const directory = entry.trim().replace(/^"(.*)"$/, '$1')
        return directory && win32.normalize(directory).toLowerCase() !== bin.toLowerCase()
      })
      return {
        PATH: [bin, ...remaining].join(win32.delimiter),
        // Qwen selects its Bash tool mode in an MSYS environment and then finds bash.exe on PATH.
        ...(agent === 'qwen-code' ? { MSYSTEM: 'MSYS' } : {})
      }
    }
    default:
      return undefined
  }
}
