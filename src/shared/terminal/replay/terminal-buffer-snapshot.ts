import type { TerminalOscLinkRange } from '../links/terminal-osc-link-ranges'
import type { TerminalOwner } from '../pty/lifecycle/terminal-owner'

export type TerminalBufferSnapshot = {
  data: string
  /** Live state that can be restored without an alternate-screen frame. */
  frameRestoreAnsi?: string
  cols: number
  rows: number
  seq?: number
  cwd?: string | null
  /** The host's tracked title when this image was taken. */
  lastTitle?: string
  source?: 'headless' | 'renderer'
  oscLinks?: TerminalOscLinkRange[]
  alternateScreen?: boolean
  /** Authoritative normal buffer captured beside an alternate-screen frame. */
  scrollbackAnsi?: string
  /** Write the incomplete escape after post-replay resets, just before live chunks. */
  pendingEscapeTailAnsi?: string
  /** Flags proven at this snapshot seq; absent is unknown, never zero. */
  kittyKeyboardFlags?: number
  /** Ordered ownership evidence proven at this snapshot's `seq`. */
  terminalOwner?: TerminalOwner
}

export type RendererTerminalBufferSnapshot = Omit<
  TerminalBufferSnapshot,
  'source' | 'alternateScreen' | 'scrollbackAnsi' | 'terminalOwner'
> & { source?: 'renderer' }

export type MainTerminalBufferSnapshot = Omit<TerminalBufferSnapshot, 'oscLinks' | 'lastTitle'> & {
  /** Bounds post-restore duplicates; equals seq when the pending delivery queue is empty. */
  pendingDeliveryStartSeq?: number
}
