import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

// Separate from `mio account` (agent accounts): this is the host's own Mio account.
export const AUTH_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['auth', 'login'],
    summary: "Sign this host's Mio in to your Mio account",
    usage: 'mio auth login [--org <id|name>] [--switch] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'org', 'switch'],
    notes: [
      'Prints a link to open in any browser, and a code. Sign in there, check the page shows the same code, and approve; nothing is pasted back.',
      'The running Mio on this host keeps the sign-in; this command never writes it. Start Mio on this host first.',
      '--switch replaces an account that is already signed in. --org picks the organization when you belong to more than one.'
    ],
    examples: ['mio auth login', 'mio auth login --org Acme', 'mio auth login --switch']
  },
  {
    path: ['auth', 'status'],
    summary: "Show which Mio account this host's Mio is signed in to",
    usage: 'mio auth status [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    notes: ['Exits 0 when signed in and 1 otherwise.'],
    examples: ['mio auth status']
  },
  {
    path: ['auth', 'logout'],
    summary: "Sign this host's Mio out of its Mio account",
    usage: 'mio auth logout [--json]',
    allowedFlags: [...GLOBAL_FLAGS],
    examples: ['mio auth logout']
  }
]
