import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'
import { MAGPIE_INSIGHTS_COMMAND_SPECS } from './magpie-insights'
import { MAGPIE_MUTATION_COMMAND_SPECS } from './magpie-mutations'

const STATUS_SPEC: CommandSpec = {
  path: ['magpie', 'status'],
  summary: 'Show Magpie gateway, CLI binary, and Web UI status',
  usage: 'mio magpie status [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Reports the gateway URL and version, the Magpie CLI binary path, and whether the managed Web UI is running, with its URL and PID.',
    'Reads the selected Mio host: pass --environment or --pairing-code to inspect a paired server.'
  ],
  examples: ['mio magpie status', 'mio magpie status --json']
}

const MODELS_SPEC: CommandSpec = {
  path: ['magpie', 'models'],
  summary: 'List the models the Magpie gateway serves',
  usage: 'mio magpie models [--search <text>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'search'],
  notes: [
    'Each row shows the model ID, provider, and key capabilities: reasoning (with its levels), tools, context window, max output, and modalities.',
    '--search filters case-insensitively over the ID, display name, owner, and Magpie label.'
  ],
  examples: ['mio magpie models', 'mio magpie models --search claude', 'mio magpie models --json']
}

const QUOTAS_SPEC: CommandSpec = {
  path: ['magpie', 'quotas'],
  summary: 'Show provider quota windows and balances',
  usage: 'mio magpie quotas [--provider <name>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'provider'],
  notes: [
    'Each entry shows the provider, plan, balance, and remaining quota windows with their reset times.',
    '--provider keeps only entries for that provider, matched case-insensitively.'
  ],
  examples: [
    'mio magpie quotas',
    'mio magpie quotas --provider anthropic',
    'mio magpie quotas --json'
  ]
}

const USAGE_SPEC: CommandSpec = {
  path: ['magpie', 'usage'],
  summary: 'Summarize Magpie calls, tokens, and estimated cost',
  usage: 'mio magpie usage [--period today|week|month|all] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'period'],
  notes: [
    'Totals cover calls, errors, retries, input/output/cache/reasoning tokens, and estimated cost, with a breakdown by model and by agent.',
    '--period defaults to today and must be one of today, week, month, or all.'
  ],
  examples: [
    'mio magpie usage',
    'mio magpie usage --period week',
    'mio magpie usage --period all --json'
  ]
}

const WEB_START_SPEC: CommandSpec = {
  path: ['magpie', 'web', 'start'],
  summary: 'Start the Magpie Web UI managed by Mio',
  usage: 'mio magpie web start [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Prints the latest Web UI status, URL, and PID once the UI is running.',
    'Starting the Web UI needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie web start', 'mio magpie web start --json']
}

const WEB_STOP_SPEC: CommandSpec = {
  path: ['magpie', 'web', 'stop'],
  summary: 'Stop the Magpie Web UI managed by Mio',
  usage: 'mio magpie web stop [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Stops the Web UI Mio manages and prints its resulting status, URL, and PID.',
    'Stopping the Web UI needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie web stop', 'mio magpie web stop --json']
}

const GATEWAY_START_SPEC: CommandSpec = {
  path: ['magpie', 'gateway', 'start'],
  summary: 'Start the Magpie gateway managed by Mio',
  usage: 'mio magpie gateway start [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Prints the latest gateway status, URL, port, PID, and role once it is running.',
    'Starting the gateway needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie gateway start', 'mio magpie gateway start --json']
}

const GATEWAY_STOP_SPEC: CommandSpec = {
  path: ['magpie', 'gateway', 'stop'],
  summary: 'Stop the Magpie gateway managed by Mio',
  usage: 'mio magpie gateway stop [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Stops the gateway Mio manages and prints its resulting status, URL, port, and PID.',
    'Stopping the gateway needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie gateway stop', 'mio magpie gateway stop --json']
}

const AGENTS_SPEC: CommandSpec = {
  path: ['magpie', 'agents'],
  summary: 'List agents Magpie routes, with their model and effort',
  usage: 'mio magpie agents [--connected] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'connected'],
  booleanFlags: ['connected'],
  notes: [
    'Each row shows the agent name, connection state, current model, effort, and config path.',
    '--connected keeps only agents currently connected to the gateway.'
  ],
  examples: ['mio magpie agents', 'mio magpie agents --connected', 'mio magpie agents --json']
}

const AGENT_SET_SPEC: CommandSpec = {
  path: ['magpie', 'agent', 'set'],
  summary: 'Set the model and optional effort for one agent',
  usage: 'mio magpie agent set <agent> <model> [--effort <level>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'agent', 'model', 'effort'],
  positionalArgs: ['agent', 'model'],
  notes: [
    '--effort must be one of default, minimal, low, medium, high, xhigh, max, or ultra.',
    'Changing an agent model needs host-admin permission on the selected Mio host.'
  ],
  examples: [
    'mio magpie agent set Claude gpt-5.5',
    'mio magpie agent set Claude gpt-5.5 --effort high',
    'mio magpie agent set Claude gpt-5.5 --json'
  ]
}

const AGENT_DISCONNECT_SPEC: CommandSpec = {
  path: ['magpie', 'agent', 'disconnect'],
  summary: 'Disconnect one agent from the Magpie gateway',
  usage: 'mio magpie agent disconnect <agent> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'agent'],
  positionalArgs: ['agent'],
  notes: [
    'Removes the agent connection and prints the remaining agents.',
    'Disconnecting an agent needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie agent disconnect Claude', 'mio magpie agent disconnect Claude --json']
}

const PROFILES_SPEC: CommandSpec = {
  path: ['magpie', 'profiles'],
  summary: 'List saved Magpie agent routing profiles',
  usage: 'mio magpie profiles [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Each profile shows its name, the agents and models it routes, and any extra agents or library servers.',
    'Save the current routing with `mio magpie profile save <name>`.'
  ],
  examples: ['mio magpie profiles', 'mio magpie profiles --json']
}

const PROFILE_SAVE_SPEC: CommandSpec = {
  path: ['magpie', 'profile', 'save'],
  summary: 'Save the current agent routing as a named profile',
  usage: 'mio magpie profile save <name> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'name'],
  positionalArgs: ['name'],
  notes: [
    'The name may contain letters, digits, dots, underscores, and dashes (at most 64 characters).',
    'Saving a profile needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie profile save work', 'mio magpie profile save work --json']
}

const PROFILE_USE_SPEC: CommandSpec = {
  path: ['magpie', 'profile', 'use'],
  summary: 'Apply a saved profile to the agent routing',
  usage: 'mio magpie profile use <name> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'name'],
  positionalArgs: ['name'],
  notes: [
    'Replaces the current agent models and efforts with the saved profile and prints the resulting agents.',
    'Applying a profile needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie profile use work', 'mio magpie profile use work --json']
}

const PROFILE_RM_SPEC: CommandSpec = {
  path: ['magpie', 'profile', 'rm'],
  summary: 'Delete a saved profile',
  usage: 'mio magpie profile rm <name> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'name'],
  positionalArgs: ['name'],
  notes: [
    'Removes the profile and prints the remaining profiles.',
    'Deleting a profile needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie profile rm work', 'mio magpie profile rm work --json']
}

const GROUPS_SPEC: CommandSpec = {
  path: ['magpie', 'groups'],
  summary: 'List Magpie routing groups and their ready members',
  usage: 'mio magpie groups [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Each group shows its id, strategy, rule count, ready/total members, and active agents.',
    'Members that are not served by the gateway are counted as unavailable.'
  ],
  examples: ['mio magpie groups', 'mio magpie groups --json']
}

const SYNC_SPEC: CommandSpec = {
  path: ['magpie', 'sync'],
  summary: 'Sync the Magpie catalog of models and providers',
  usage: 'mio magpie sync [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: [
    'Runs the Magpie catalog sync and prints its output.',
    'Syncing the catalog needs host-admin permission on the selected Mio host.'
  ],
  examples: ['mio magpie sync', 'mio magpie sync --json']
}

export const MAGPIE_COMMAND_SPECS: CommandSpec[] = [
  STATUS_SPEC,
  MODELS_SPEC,
  QUOTAS_SPEC,
  USAGE_SPEC,
  ...MAGPIE_INSIGHTS_COMMAND_SPECS,
  WEB_START_SPEC,
  WEB_STOP_SPEC,
  GATEWAY_START_SPEC,
  GATEWAY_STOP_SPEC,
  AGENTS_SPEC,
  AGENT_SET_SPEC,
  AGENT_DISCONNECT_SPEC,
  PROFILES_SPEC,
  PROFILE_SAVE_SPEC,
  PROFILE_USE_SPEC,
  PROFILE_RM_SPEC,
  GROUPS_SPEC,
  SYNC_SPEC,
  ...MAGPIE_MUTATION_COMMAND_SPECS
]
