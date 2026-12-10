import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const ACCOUNTS_SPEC: CommandSpec = {
  path: ['magpie', 'accounts'],
  summary: 'List subscription accounts Magpie routes per agent',
  usage: 'mio magpie accounts [--agent <name>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'agent'],
  notes: [
    'Each account shows its agent, signed-in user, plan, active/on state, and remaining quota windows with reset times.',
    '--agent keeps only accounts for that agent.'
  ],
  examples: [
    'mio magpie accounts',
    'mio magpie accounts --agent Claude',
    'mio magpie accounts --json'
  ]
}

const ACCOUNT_SWITCH_SPEC: CommandSpec = {
  path: ['magpie', 'account', 'switch'],
  summary: 'Switch the active subscription account for one agent',
  usage: 'mio magpie account switch <agent> <target> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'agent', 'target'],
  positionalArgs: ['agent', 'target'],
  notes: [
    'The target selects which signed-in account the agent uses, then prints the resulting accounts.',
    'Switching an account needs host-admin permission on the selected Mio host.'
  ],
  examples: [
    'mio magpie account switch Claude work',
    'mio magpie account switch Claude work --json'
  ]
}

const ACCOUNT_REFRESH_SPEC: CommandSpec = {
  path: ['magpie', 'account', 'refresh'],
  summary: 'Re-read every account sign-in and quota from Magpie',
  usage: 'mio magpie account refresh [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Asks Magpie to refresh its account snapshot, then prints the resulting accounts.',
    'Refreshing accounts needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie account refresh', 'mio magpie account refresh --json']
}

const PROVIDERS_SPEC: CommandSpec = {
  path: ['magpie', 'providers'],
  summary: 'List Magpie providers, their sign-in state, and models',
  usage: 'mio magpie providers [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Each row shows the provider id and name, host, redacted sign-in identity, enabled state, model counts, and active agents.',
    'Sign-in identities are redacted; key material is never printed.'
  ],
  examples: ['mio magpie providers', 'mio magpie providers --json']
}

const SESSIONS_SPEC: CommandSpec = {
  path: ['magpie', 'sessions'],
  summary: 'Summarize per-session cost and token usage over recent days',
  usage: 'mio magpie sessions [--days <n>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'days'],
  notes: [
    'Shows the date range, total cost, token totals, active days, and top models for session usage.',
    '--days must be an integer from 1 to 90 and defaults to 7; prints an unavailable notice when Magpie tracks no sessions.'
  ],
  examples: ['mio magpie sessions', 'mio magpie sessions --days 30', 'mio magpie sessions --json']
}

const LOGS_SPEC: CommandSpec = {
  path: ['magpie', 'logs'],
  summary: 'Print recent Magpie gateway log lines',
  usage: 'mio magpie logs [--lines <n>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'lines'],
  notes: [
    'Prints the newest gateway log lines with secrets redacted.',
    '--lines must be an integer from 1 to 200 and defaults to 50.'
  ],
  examples: ['mio magpie logs', 'mio magpie logs --lines 100', 'mio magpie logs --json']
}

export const MAGPIE_INSIGHTS_COMMAND_SPECS: CommandSpec[] = [
  ACCOUNTS_SPEC,
  ACCOUNT_SWITCH_SPEC,
  ACCOUNT_REFRESH_SPEC,
  PROVIDERS_SPEC,
  SESSIONS_SPEC,
  LOGS_SPEC
]
