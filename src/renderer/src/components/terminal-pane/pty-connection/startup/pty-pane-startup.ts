import type { TerminalState } from '@/store/terminals/terminal-state'

export type PtyPaneStartup = Omit<
  TerminalState['pendingStartupByTabId'][string],
  'trustWorktreeId'
> | null
