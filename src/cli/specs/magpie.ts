import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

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

export const MAGPIE_COMMAND_SPECS: CommandSpec[] = [
  STATUS_SPEC,
  MODELS_SPEC,
  QUOTAS_SPEC,
  USAGE_SPEC,
  WEB_START_SPEC,
  WEB_STOP_SPEC
]
