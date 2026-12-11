import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { TerminalQuickCommand } from '../../../../../shared/terminal/quick-commands/terminal-quick-command-types'

export type HostedTerminalQuickCommand = {
  command: TerminalQuickCommand
  hostId: ExecutionHostId
  hostLabel: string
  key: string
}

export type TerminalQuickCommandHost = {
  commands: readonly HostedTerminalQuickCommand[]
  hostId: ExecutionHostId
  label: string
}

export type TerminalQuickCommandMenuHost = Omit<TerminalQuickCommandHost, 'commands'> & {
  globalCommands: HostedTerminalQuickCommand[]
  repoCommands: HostedTerminalQuickCommand[]
}

export function getQuickCommandRuntimeEnvironmentId(hostId: ExecutionHostId): string | undefined {
  const host = parseExecutionHostId(hostId)
  return host?.kind === 'runtime' ? host.environmentId : undefined
}

export function createTerminalQuickCommandHost(
  hostId: ExecutionHostId,
  label: string,
  commands: readonly TerminalQuickCommand[] | undefined
): TerminalQuickCommandHost {
  return {
    hostId,
    label,
    commands: (commands ?? []).map((command) => ({
      command,
      hostId,
      hostLabel: label,
      key: `${hostId}\0${command.id}`
    }))
  }
}

export function createLocalTerminalQuickCommandHost(
  label: string,
  commands: readonly TerminalQuickCommand[] | undefined,
  proxyEnvironmentId: string | undefined,
  proxyCommands: readonly TerminalQuickCommand[] | undefined
): TerminalQuickCommandHost {
  const local = createTerminalQuickCommandHost(LOCAL_EXECUTION_HOST_ID, label, commands)
  if (!proxyEnvironmentId || !proxyCommands) {
    return local
  }
  const proxy = createTerminalQuickCommandHost(
    toRuntimeExecutionHostId(proxyEnvironmentId),
    label,
    proxyCommands
  )
  // Existing commands keep their storage route and history key when the two collections share a row.
  return { ...proxy, commands: [...local.commands, ...proxy.commands] }
}
