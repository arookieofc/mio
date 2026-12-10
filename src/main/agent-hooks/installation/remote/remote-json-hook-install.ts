import type { SFTPWrapper } from 'ssh2'
import type {
  AgentHookInstallStatus,
  AgentHookTarget
} from '../../../../shared/agent-hook-listener/configuration/agent-hook-types'
import type { HooksConfig } from '../configuration/hook-config-schema'
import { readHooksJsonRemote, writeHooksJsonRemote } from '../configuration/hooks-json-remote'
import { writeManagedScriptRemote } from '../scripts/managed-script-write-remote'

export async function installRemoteJsonHooks(
  sftp: SFTPWrapper,
  options: {
    agent: AgentHookTarget
    configPath: string
    scriptPath: string
    parseFailure: string
    configure: (config: HooksConfig) => HooksConfig
    script: () => string
  }
): Promise<AgentHookInstallStatus> {
  const { agent, configPath, scriptPath, parseFailure, configure, script } = options
  const errorStatus = (detail: string): AgentHookInstallStatus => ({
    agent,
    state: 'error',
    configPath,
    managedHooksPresent: false,
    detail
  })
  try {
    const config = await readHooksJsonRemote(sftp, configPath)
    if (!config) {
      return errorStatus(parseFailure)
    }
    const nextConfig = configure(config)
    await writeManagedScriptRemote(sftp, scriptPath, script())
    await writeHooksJsonRemote(sftp, configPath, nextConfig)
    return { agent, state: 'installed', configPath, managedHooksPresent: true, detail: null }
  } catch (error) {
    return errorStatus(error instanceof Error ? error.message : String(error))
  }
}
