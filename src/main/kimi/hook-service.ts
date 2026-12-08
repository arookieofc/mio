import {
  chmod,
  copyFile,
  mkdir,
  readFile,
  rename,
  stat,
  unlink,
  writeFile
} from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, posix as pathPosix } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { SFTPWrapper } from 'ssh2'
import type {
  AgentHookInstallState,
  AgentHookInstallStatus
} from '../../shared/agent-hook-listener/configuration/agent-hook-types'
import { isDefinitiveAbsence } from '../../shared/errors/definitive-filesystem-absence'
import { buildWindowsAgentHookCurlPostCommand } from '../agent-hooks/installation/commands/windows-agent-hook-post-command'
import { createManagedCommandMatcher } from '../agent-hooks/installation/commands/managed-hook-command-matching'
import { getSharedManagedScriptPath } from '../agent-hooks/installation/scripts/managed-hook-script-path'
import { wrapPosixHookCommand } from '../agent-hooks/installation/commands/posix-hook-command'
import { writeManagedScript } from '../agent-hooks/installation/scripts/managed-hook-script-write'
import { wrapWindowsBatchHookCommand } from '../agent-hooks/installation/commands/windows-direct-cmd-hook-command'
import { refreshManagedScriptIfPresent } from '../agent-hooks/installation/scripts/managed-hook-script-refresh'
import {
  readTextFileRemote,
  writeTextFileRemoteAtomic
} from '../agent-hooks/installation/remote/hook-text-files-remote'
import { writeManagedScriptRemote } from '../agent-hooks/installation/scripts/managed-script-write-remote'
import {
  buildPosixHookPayloadCapture,
  buildPosixHookSpoolLines,
  buildWindowsHookEnvironmentGuardLines
} from '../agent-hooks/installation/scripts/hook-stdin-contract'
import { posixCurlCommand } from '../agent-hooks/installation/scripts/hook-post-command'
import {
  applyManagedKimiHooks,
  KIMI_HOOK_EVENTS,
  readManagedKimiHookEvents,
  removeManagedKimiHooks
} from './kimi-hook-config-toml'

// Honor the same KIMI_CODE_HOME as the CLI and session scanner.
function getKimiHome(): string {
  return process.env.KIMI_CODE_HOME?.trim() || join(homedir(), '.kimi-code')
}

function getConfigPath(): string {
  return join(getKimiHome(), 'config.toml')
}

const UNMERGEABLE_CONFIG_DETAIL =
  "Could not add Mio's [[hooks]] without making Kimi config.toml invalid. Remove the inline `hooks = [...]` line from config.toml or convert it to [[hooks]] tables, then restart Mio."

// Kimi uses cmd.exe on Windows and sh elsewhere; Git Bash is only for its Shell tool.
const POSIX_SCRIPT_FILE_NAME = 'kimi-hook.sh'
const WINDOWS_SCRIPT_FILE_NAME = 'kimi-hook.cmd'

// Share ownership across status/install/remove/orphan recovery, including legacy .sh entries on Windows.
const isManagedKimiCommand = createManagedCommandMatcher(POSIX_SCRIPT_FILE_NAME)

function getManagedScriptPath(): string {
  return getSharedManagedScriptPath(
    process.platform === 'win32' ? WINDOWS_SCRIPT_FILE_NAME : POSIX_SCRIPT_FILE_NAME
  )
}

export function getManagedCommand(scriptPath: string): string {
  // Forward slashes preserve ownership matching against still-escaped TOML literals.
  return process.platform === 'win32'
    ? wrapWindowsBatchHookCommand(scriptPath)
    : wrapPosixHookCommand(scriptPath)
}

function getManagedScript(target: 'local' | 'posix' = 'local'): string {
  if (target === 'local' && process.platform === 'win32') {
    return [
      '@echo off',
      'setlocal',
      // Refresh endpoint credentials for PTYs surviving an Mio restart.
      'if defined MIO_AGENT_HOOK_ENDPOINT if exist "%MIO_AGENT_HOOK_ENDPOINT%" call "%MIO_AGENT_HOOK_ENDPOINT%" 2>nul',
      ...buildWindowsHookEnvironmentGuardLines(),
      buildWindowsAgentHookCurlPostCommand('kimi'),
      'exit /b 0',
      ''
    ].join('\r\n')
  }
  return [
    '#!/bin/sh',
    ...buildPosixHookPayloadCapture(),
    ...buildPosixHookSpoolLines('kimi'),
    // Refresh endpoint credentials for PTYs surviving an Mio restart.
    'if [ -n "$MIO_AGENT_HOOK_ENDPOINT" ] && [ -r "$MIO_AGENT_HOOK_ENDPOINT" ]; then',
    '  . "$MIO_AGENT_HOOK_ENDPOINT" 2>/dev/null || :',
    'fi',
    'if [ -z "$MIO_AGENT_HOOK_PORT" ] || [ -z "$MIO_AGENT_HOOK_TOKEN" ] || [ -z "$MIO_PANE_KEY" ]; then',
    '  spool_hook_event',
    '  exit 0',
    'fi',
    // Form fields preserve arbitrary path text; stdin keeps large payloads off curl's command line for EDR.
    `printf '%s' "$payload" | ${posixCurlCommand()} -sS -X POST "http://127.0.0.1:\${MIO_AGENT_HOOK_PORT}/hook/kimi" \\`,
    '  --connect-timeout 0.5 --max-time 1.5 \\',
    '  -H "Content-Type: application/x-www-form-urlencoded" \\',
    '  -H "X-Mio-Agent-Hook-Token: ${MIO_AGENT_HOOK_TOKEN}" \\',
    '  --data-urlencode "paneKey=${MIO_PANE_KEY}" \\',
    '  --data-urlencode "tabId=${MIO_TAB_ID}" \\',
    '  --data-urlencode "launchToken=${MIO_AGENT_LAUNCH_TOKEN}" \\',
    '  --data-urlencode "worktreeId=${MIO_WORKTREE_ID}" \\',
    '  --data-urlencode "env=${MIO_AGENT_HOOK_ENV}" \\',
    '  --data-urlencode "version=${MIO_AGENT_HOOK_VERSION}" \\',
    '  --data-urlencode "payload@-" >/dev/null 2>&1 || spool_hook_event',
    'exit 0',
    ''
  ].join('\n')
}

/** Empty means missing; null means unreadable and must surface an error. */
async function readConfigToml(configPath: string): Promise<string | null> {
  try {
    return await readFile(configPath, 'utf-8')
  } catch (error) {
    return isDefinitiveAbsence(error) ? '' : null
  }
}

// Atomic replacement protects interrupted writes; a rolling backup permits recovery.
async function writeConfigToml(configPath: string, text: string): Promise<void> {
  const dir = dirname(configPath)
  await mkdir(dir, { recursive: true })
  // Atomic rename gives the config the temp file's mode.
  let mode = 0o600
  try {
    if ((await readFile(configPath, 'utf-8')) === text) {
      return
    }
  } catch {}
  try {
    mode = (await stat(configPath)).mode & 0o777
  } catch (error) {
    // Concurrent deletion leaves no mode to preserve; other errors must propagate.
    if (!isDefinitiveAbsence(error)) {
      throw error
    }
  }
  const tmpPath = join(dir, `.${Date.now()}-${randomUUID()}.tmp`)
  try {
    await writeFile(tmpPath, text, { encoding: 'utf-8', mode: 0o600 })
    await chmod(tmpPath, mode)
    try {
      await copyFile(configPath, `${configPath}.bak`)
    } catch (error) {
      if (!isDefinitiveAbsence(error)) {
        throw error
      }
    }
    await rename(tmpPath, configPath)
  } finally {
    try {
      await unlink(tmpPath)
    } catch {
      // best effort
    }
  }
}

function buildStatus(present: Set<string>, configPath: string): AgentHookInstallStatus {
  const missing = KIMI_HOOK_EVENTS.filter((event) => !present.has(event))
  let state: AgentHookInstallState
  let detail: string | null
  if (missing.length === 0) {
    state = 'installed'
    detail = null
  } else if (present.size === 0) {
    state = 'not_installed'
    detail = null
  } else {
    state = 'partial'
    detail = `Managed hook missing for events: ${missing.join(', ')}`
  }
  return { agent: 'kimi', state, configPath, managedHooksPresent: present.size > 0, detail }
}

export class KimiHookService {
  async refreshManagedScripts(): Promise<void> {
    await refreshManagedScriptIfPresent(getManagedScriptPath(), getManagedScript())
  }

  async getStatus(): Promise<AgentHookInstallStatus> {
    const configPath = getConfigPath()
    const text = await readConfigToml(configPath)
    if (text === null) {
      return {
        agent: 'kimi',
        state: 'error',
        configPath,
        managedHooksPresent: false,
        detail: 'Could not read Kimi config.toml'
      }
    }
    return buildStatus(readManagedKimiHookEvents(text, isManagedKimiCommand), configPath)
  }

  async install(): Promise<AgentHookInstallStatus> {
    const configPath = getConfigPath()
    const text = await readConfigToml(configPath)
    if (text === null) {
      return {
        agent: 'kimi',
        state: 'error',
        configPath,
        managedHooksPresent: false,
        detail: 'Could not read Kimi config.toml'
      }
    }
    const scriptPath = getManagedScriptPath()
    const next = applyManagedKimiHooks(text, getManagedCommand(scriptPath), isManagedKimiCommand)
    if (next?.installed) {
      // Write the script first so config.toml never points at a missing script.
      writeManagedScript(scriptPath, getManagedScript())
    }
    // A refused merge still writes the repaired text that drops a stale duplicate block.
    if (next) {
      await writeConfigToml(configPath, next.text)
    }
    if (!next?.installed) {
      console.warn(
        `[agent-hooks] Kimi managed hook install failed for ${configPath}: ${UNMERGEABLE_CONFIG_DETAIL}`
      )
      return {
        agent: 'kimi',
        state: 'error',
        configPath,
        managedHooksPresent: false,
        detail: UNMERGEABLE_CONFIG_DETAIL
      }
    }
    return await this.getStatus()
  }

  // Remote hooks assume POSIX sh.
  async installRemote(sftp: SFTPWrapper, remoteHome: string): Promise<AgentHookInstallStatus> {
    const remoteConfigPath = pathPosix.join(remoteHome, '.kimi-code', 'config.toml')
    const remoteScriptPath = pathPosix.join(
      remoteHome,
      '.mio',
      'agent-hooks',
      POSIX_SCRIPT_FILE_NAME
    )
    try {
      // Kimi creates config lazily; a missing remote file starts empty.
      const text = (await readTextFileRemote(sftp, remoteConfigPath)) ?? ''
      const next = applyManagedKimiHooks(
        text,
        wrapPosixHookCommand(remoteScriptPath),
        isManagedKimiCommand
      )
      if (!next?.installed) {
        if (next) {
          await writeTextFileRemoteAtomic(sftp, remoteConfigPath, next.text)
        }
        throw new Error(UNMERGEABLE_CONFIG_DETAIL)
      }
      // Write the script first so config.toml never points at a missing script.
      await writeManagedScriptRemote(sftp, remoteScriptPath, getManagedScript('posix'))
      await writeTextFileRemoteAtomic(sftp, remoteConfigPath, next.text)
      return {
        agent: 'kimi',
        state: 'installed',
        configPath: remoteConfigPath,
        managedHooksPresent: true,
        detail: null
      }
    } catch (err) {
      return {
        agent: 'kimi',
        state: 'error',
        configPath: remoteConfigPath,
        managedHooksPresent: false,
        detail: err instanceof Error ? err.message : String(err)
      }
    }
  }

  async remove(): Promise<AgentHookInstallStatus> {
    const configPath = getConfigPath()
    const text = await readConfigToml(configPath)
    if (text === null) {
      return {
        agent: 'kimi',
        state: 'error',
        configPath,
        managedHooksPresent: false,
        detail: 'Could not read Kimi config.toml'
      }
    }
    const { text: nextText, changed } = removeManagedKimiHooks(text, isManagedKimiCommand)
    if (changed) {
      await writeConfigToml(configPath, nextText)
    }
    return await this.getStatus()
  }
}

export const kimiHookService = new KimiHookService()
