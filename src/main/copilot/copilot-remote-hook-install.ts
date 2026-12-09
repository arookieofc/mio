import type { SFTPWrapper } from 'ssh2'
import type { AgentHookInstallStatus } from '../../shared/agent-hook-listener/configuration/agent-hook-types'
import type { HookDefinition } from '../agent-hooks/installation/configuration/hook-config-schema'
import { buildInstalledManagedHookEvents } from '../agent-hooks/installation/configuration/managed-hooks-json-events'
import { installRemoteJsonHooks } from '../agent-hooks/installation/remote/remote-json-hook-install'
import { COPILOT_EVENTS, getPosixManagedCommand } from './copilot-managed-hook-definitions'
import { getManagedScript } from './copilot-managed-script'

function getRemoteManagedHookDefinition(command: string): HookDefinition {
  return { type: 'command', bash: command, timeoutSec: 5 }
}

export async function installCopilotHooksRemote(
  sftp: SFTPWrapper,
  remoteHome: string
): Promise<AgentHookInstallStatus> {
  const home = remoteHome.replace(/\/$/, '')
  const remoteConfigPath = `${home}/.copilot/hooks/mio.json`
  const remoteScriptPath = `${home}/.mio/agent-hooks/copilot-hook.sh`

  return installRemoteJsonHooks(sftp, {
    agent: 'copilot',
    configPath: remoteConfigPath,
    scriptPath: remoteScriptPath,
    parseFailure: 'Could not parse remote Copilot hooks/mio.json',
    configure: (config) => {
      const nextHooks = buildInstalledManagedHookEvents(
        config,
        COPILOT_EVENTS,
        (eventName) => getPosixManagedCommand(remoteScriptPath, eventName),
        'copilot-hook.sh',
        (command) => getRemoteManagedHookDefinition(command)
      )
      config.version = 1
      delete config.disableAllHooks
      config.hooks = nextHooks
      return config
    },
    script: () => getManagedScript('posix')
  })
}
