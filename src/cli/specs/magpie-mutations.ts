import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

const PRESETS_SPEC: CommandSpec = {
  path: ['magpie', 'presets'],
  summary: 'List built-in Magpie provider presets',
  usage: 'mio magpie presets [--json]',
  allowedFlags: [...GLOBAL_FLAGS],
  notes: ['Lists preset vendor names, IDs, and whether each is already added.'],
  examples: ['mio magpie presets', 'mio magpie presets --json']
}

const PROVIDER_ADD_SPEC: CommandSpec = {
  path: ['magpie', 'provider', 'add'],
  summary: 'Add a preset or custom provider to Magpie',
  usage:
    'mio magpie provider add <preset-or-name> [--url <url>] [--endpoint url|anthropic|responses|gemini] [--id <id>] [--name <name>] [--models <list>] [--key-stdin] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'target', 'url', 'endpoint', 'id', 'name', 'models', 'key-stdin'],
  positionalArgs: ['target'],
  booleanFlags: ['key-stdin'],
  notes: [
    'Omit --url to add a built-in preset ID; pass --url to configure a custom provider.',
    'API keys are read only from stdin via --key-stdin and never accepted in CLI flags.'
  ],
  examples: [
    'echo sk-... | mio magpie provider add deepseek --key-stdin',
    'mio magpie provider add "My Relay" --url https://relay.example.com/v1 --endpoint url'
  ]
}

const PROVIDER_ENABLE_SPEC: CommandSpec = {
  path: ['magpie', 'provider', 'enable'],
  summary: 'Enable a Magpie provider',
  usage: 'mio magpie provider enable <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  examples: ['mio magpie provider enable deepseek']
}

const PROVIDER_DISABLE_SPEC: CommandSpec = {
  path: ['magpie', 'provider', 'disable'],
  summary: 'Disable a Magpie provider',
  usage: 'mio magpie provider disable <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  examples: ['mio magpie provider disable deepseek']
}

const PROVIDER_KEY_SPEC: CommandSpec = {
  path: ['magpie', 'provider', 'key'],
  summary: 'Update a Magpie provider API key from stdin',
  usage: 'echo <key> | mio magpie provider key <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  notes: ['Reads the replacement API key from stdin so it stays out of shell history.'],
  examples: ['echo sk-... | mio magpie provider key deepseek']
}

const PROVIDER_TEST_SPEC: CommandSpec = {
  path: ['magpie', 'provider', 'test'],
  summary: 'Test a Magpie provider connection',
  usage: 'mio magpie provider test <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  examples: ['mio magpie provider test deepseek']
}

const PROVIDER_RM_SPEC: CommandSpec = {
  path: ['magpie', 'provider', 'rm'],
  summary: 'Remove a Magpie provider',
  usage: 'mio magpie provider rm <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  examples: ['mio magpie provider rm deepseek']
}

const GROUP_SHOW_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'show'],
  summary: 'Show a Magpie routing group, members, and rules',
  usage: 'mio magpie group show <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  examples: ['mio magpie group show smart-split', 'mio magpie group show group/muse --json']
}

const GROUP_ADD_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'add'],
  summary: 'Create a Magpie routing group',
  usage:
    'mio magpie group add <name> --models <m1,m2> [--routing <strategy>] [--stays <mode>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'name', 'models', 'routing', 'stays'],
  positionalArgs: ['name'],
  examples: [
    'mio magpie group add "Fast Pool" --models openai/gpt-5,deepseek/deepseek-chat --routing order'
  ]
}

const GROUP_SET_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'set'],
  summary: 'Update a Magpie routing group',
  usage:
    'mio magpie group set <id> [--name <name>] [--models <m1,m2>] [--routing <strategy>] [--stays <mode>] [--note <text>] [--pick <model>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id', 'name', 'models', 'routing', 'stays', 'note', 'pick'],
  positionalArgs: ['id'],
  examples: ['mio magpie group set fast-pool --routing smart --stays session']
}

const GROUP_RM_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'rm'],
  summary: 'Remove or hide a Magpie routing group',
  usage: 'mio magpie group rm <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  examples: ['mio magpie group rm fast-pool']
}

const GROUP_RESTORE_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'restore'],
  summary: 'Restore a hidden auto routing group',
  usage: 'mio magpie group restore <id> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'id'],
  positionalArgs: ['id'],
  examples: ['mio magpie group restore auto-gpt-5-5']
}

const GROUP_RULE_ADD_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'rule', 'add'],
  summary: 'Add a routing rule to a Magpie group',
  usage:
    'mio magpie group rule add <group> --use <m1,m2> [--use-effort <level>] [--tokens <n>] [--images] [--effort <level>] [--agents <a,b>] [--intent <text>] [--compact] [--time <HH:MM-HH:MM>] [--days <days>] [--tz <zone>] [--json]',
  allowedFlags: [
    ...GLOBAL_FLAGS,
    'group',
    'use',
    'use-effort',
    'tokens',
    'images',
    'effort',
    'agents',
    'intent',
    'compact',
    'time',
    'days',
    'tz'
  ],
  positionalArgs: ['group'],
  booleanFlags: ['images', 'compact'],
  examples: ['mio magpie group rule add fast-pool --use deepseek/deepseek-chat --tokens 200k']
}

const GROUP_RULE_RM_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'rule', 'rm'],
  summary: 'Remove a routing rule by 1-based index',
  usage: 'mio magpie group rule rm <group> <index> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'group', 'index'],
  positionalArgs: ['group', 'index'],
  examples: ['mio magpie group rule rm fast-pool 1']
}

const GROUP_RULE_MV_SPEC: CommandSpec = {
  path: ['magpie', 'group', 'rule', 'mv'],
  summary: 'Move a routing rule to a new 1-based position',
  usage: 'mio magpie group rule mv <group> <from> <to> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'group', 'from', 'to'],
  positionalArgs: ['group', 'from', 'to'],
  examples: ['mio magpie group rule mv fast-pool 2 1']
}

const ACCOUNT_FORGET_SPEC: CommandSpec = {
  path: ['magpie', 'account', 'forget'],
  summary: 'Forget a saved subscription account sign-in',
  usage: 'mio magpie account forget <agent> <target> [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'agent', 'target'],
  positionalArgs: ['agent', 'target'],
  examples: ['mio magpie account forget claude user@example.com']
}

const REQUESTS_SPEC: CommandSpec = {
  path: ['magpie', 'requests'],
  summary: 'List recent Magpie gateway request telemetry',
  usage:
    'mio magpie requests [--window 15m|1h|6h|24h|7d] [--limit <n>] [--provider <id>] [--account <name>] [--json]',
  allowedFlags: [...GLOBAL_FLAGS, 'window', 'limit', 'provider', 'account'],
  examples: ['mio magpie requests', 'mio magpie requests --window 24h --limit 20 --json']
}

export const MAGPIE_MUTATION_COMMAND_SPECS: CommandSpec[] = [
  PRESETS_SPEC,
  PROVIDER_ADD_SPEC,
  PROVIDER_ENABLE_SPEC,
  PROVIDER_DISABLE_SPEC,
  PROVIDER_KEY_SPEC,
  PROVIDER_TEST_SPEC,
  PROVIDER_RM_SPEC,
  GROUP_SHOW_SPEC,
  GROUP_ADD_SPEC,
  GROUP_SET_SPEC,
  GROUP_RM_SPEC,
  GROUP_RESTORE_SPEC,
  GROUP_RULE_ADD_SPEC,
  GROUP_RULE_RM_SPEC,
  GROUP_RULE_MV_SPEC,
  ACCOUNT_FORGET_SPEC,
  REQUESTS_SPEC
]
