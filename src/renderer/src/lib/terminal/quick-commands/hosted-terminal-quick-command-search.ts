import { searchTerminalQuickCommands } from '../../../../../shared/terminal/quick-commands/terminal-quick-command-search'
import type { HostedTerminalQuickCommand } from './terminal-quick-command-host-collections'

export function searchHostedTerminalQuickCommands(
  entries: readonly HostedTerminalQuickCommand[],
  query: string
): HostedTerminalQuickCommand[] {
  const entryByCommand = new Map(entries.map((entry) => [entry.command, entry]))
  return searchTerminalQuickCommands(
    entries.map((entry) => entry.command),
    query
  ).flatMap((command) => entryByCommand.get(command) ?? [])
}
