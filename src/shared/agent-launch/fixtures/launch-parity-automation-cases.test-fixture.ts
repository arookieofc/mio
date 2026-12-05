// Desktop automation parity (row 5): renderer asserts the request, main feeds it to pty:spawn. C7/C5 compare against this table.
import type {
  LaunchClient,
  LaunchWorkspace,
  WindowProviderFacts
} from './launch-parity-window-request.test-fixture'
import { POSIX_PATH, WIN_PATH, WSL_PATH } from './launch-parity-window-cases.test-fixture'

export type AutomationLaunchCase = {
  name: string
  client: LaunchClient
  workspace: LaunchWorkspace
  settings?: Record<string, unknown>
  agent: 'claude' | 'codex' | 'aider'
  /** The run title; every dispatch passes "<automation name> run <n>". */
  title: string
  request: { command: string; agentCommand: string; shellOverride?: string }
  provider: WindowProviderFacts
}

// Why an apostrophe: it is the byte that tells POSIX and PowerShell quoting apart.
export const AUTOMATION_PROMPT = "don't stop"
const SKIP = '--dangerously-skip-permissions'
const POSIX_CLAUDE = `claude '${SKIP}'`
const posix = { command: `${POSIX_CLAUDE} 'don'"'"'t stop'`, agentCommand: POSIX_CLAUDE }
const powershell = { command: `${POSIX_CLAUDE} 'don''t stop'`, agentCommand: POSIX_CLAUDE }
const CODEX = "codex '--dangerously-bypass-approvals-and-sandbox'"
const CODEX_LAUNCH =
  "codex '-c' 'check_for_update_on_startup=false' '-c' 'disable_paste_burst=true' '--dangerously-bypass-approvals-and-sandbox'"
const AGENT_COMMAND = {
  codex: { command: `${CODEX_LAUNCH} 'don'"'"'t stop'`, agentCommand: CODEX },
  aider: {
    command: "aider '--yes-always' '--no-check-update' '--no-show-release-notes'",
    agentCommand: "aider '--yes-always'"
  }
} as const
const ZSH = { shellOverride: '/bin/zsh' }
const PWSH = { shellOverride: 'powershell.exe', terminalWindowsWslDistro: null }
const WSL_EXE = { shellOverride: 'wsl.exe', terminalWindowsWslDistro: 'Ubuntu' }
const repo = (path: string): LaunchWorkspace => ({ kind: 'repo', path })
type AutomationCaseFields = Omit<AutomationLaunchCase, 'name' | 'agent' | 'title'> &
  Partial<Pick<AutomationLaunchCase, 'agent'>>
const automation = (name: string, fields: AutomationCaseFields): AutomationLaunchCase => ({
  name,
  agent: 'claude',
  title: 'Nightly audit run 3',
  ...fields
})

// Only local WSL workspaces send shellOverride; quote for the execution host’s OS, independently of shell, matching window tabs.
export const AUTOMATION_LAUNCH_CASES: AutomationLaunchCase[] = [
  automation('macOS repo', {
    client: 'darwin',
    workspace: repo(POSIX_PATH),
    request: posix,
    provider: ZSH
  }),
  automation('Windows C: repo, default PowerShell', {
    client: 'win32',
    workspace: repo(WIN_PATH),
    request: powershell,
    provider: PWSH
  }),
  automation('Windows wsl$ repo, no saved runtime', {
    client: 'win32',
    workspace: repo(WSL_PATH),
    request: { ...posix, shellOverride: 'wsl.exe' },
    provider: WSL_EXE
  }),
  automation('Linux repo, codex', {
    client: 'linux',
    agent: 'codex',
    workspace: repo(POSIX_PATH),
    request: AGENT_COMMAND.codex,
    provider: ZSH
  }),
  // stdin-after-start: the prompt is pasted after launch, never on argv.
  automation('Linux repo, aider', {
    client: 'linux',
    agent: 'aider',
    workspace: repo(POSIX_PATH),
    request: AGENT_COMMAND.aider,
    provider: ZSH
  })
]
