import type { CommandSpec } from '../discovery/command-spec'
import { LOCAL_COMMAND_FLAGS } from '../arguments/args'

export const AGENT_HOOK_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['agent', 'hooks', 'prepare-codex'],
    summary: "Prepare a WSL pane's Mio-managed Codex home before a shell launch",
    usage: 'mio agent hooks prepare-codex',
    allowedFlags: [...LOCAL_COMMAND_FLAGS]
  },
  {
    path: ['agent', 'hooks', 'status'],
    summary: 'Show whether Mio-managed agent status hooks are enabled',
    usage: 'mio agent hooks status [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS],
    examples: ['mio agent hooks status', 'mio agent hooks status --json']
  },
  {
    path: ['agent', 'hooks', 'off'],
    summary: 'Disable Mio-managed agent status hooks and remove local hook entries',
    usage: 'mio agent hooks off [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS],
    examples: ['mio agent hooks off']
  },
  {
    path: ['agent', 'hooks', 'on'],
    summary: 'Enable Mio-managed agent status hooks',
    usage: 'mio agent hooks on [--json]',
    allowedFlags: [...LOCAL_COMMAND_FLAGS],
    examples: ['mio agent hooks on']
  }
]
