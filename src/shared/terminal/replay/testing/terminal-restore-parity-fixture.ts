// Share renderer-parity fixtures across main/renderer fuzz suites; their tsconfigs exclude each other’s sources.
import { Terminal } from '@xterm/headless'
import { SerializeAddon } from '@xterm/addon-serialize'
import { Unicode11Addon } from '@xterm/addon-unicode11'
import { activateMioTerminalUnicodeProvider } from '../../appearance/terminal-unicode-provider'
import { DESKTOP_TERMINAL_SCROLLBACK_ROWS_DEFAULT } from '../terminal-scrollback-policy'
import {
  readSavedCursorRegister,
  serializeWithAbsoluteCursor
} from '../terminal-serialize-absolute-cursor'
import {
  ABORT_TRUNCATED_CONTROL_STRING,
  buildSnapshotReplayPrologue
} from '../../protocol/input-modes/terminal-mode-reset-profiles'

export type ParityTerminal = {
  terminal: Terminal
  serializeAddon: SerializeAddon
}

/** Match renderer buffer state: scrollback/Kitty options, Unicode11 and Mio ZWJ. Font/cursor/render options do not affect cells. */
export function createRendererParityTerminal(dims: { cols: number; rows: number }): ParityTerminal {
  const terminal = new Terminal({
    cols: dims.cols,
    rows: dims.rows,
    scrollback: DESKTOP_TERMINAL_SCROLLBACK_ROWS_DEFAULT,
    allowProposedApi: true,
    vtExtensions: { kittyKeyboard: true }
  })
  const serializeAddon = new SerializeAddon()
  terminal.loadAddon(serializeAddon)
  terminal.loadAddon(new Unicode11Addon())
  activateMioTerminalUnicodeProvider(terminal)
  return { terminal, serializeAddon }
}

export function writeToTerminal(terminal: Terminal, data: string): Promise<void> {
  return new Promise((resolve) => terminal.write(data, resolve))
}

/** Bottom-anchored visible screen rows (baseY, not viewportY — scroll intent
 *  is enforced separately by the production restore path). */
export function visibleRows(terminal: Terminal): string[] {
  const buffer = terminal.buffer.active
  const rows: string[] = []
  for (let y = 0; y < terminal.rows; y++) {
    rows.push(buffer.getLine(buffer.baseY + y)?.translateToString(true) ?? '')
  }
  return rows
}

// xterm attribute color modes (Attributes CM_* in xterm's buffer model).

export function cursorPosition(terminal: Terminal): { x: number; y: number } {
  return { x: terminal.buffer.active.cursorX, y: terminal.buffer.active.cursorY }
}

// Reuse production preambles: duplicated pre-#14241 bytes invalidated fuzz/parity checks (#12101). Fresh harness terminals start on normal.
export const SNAPSHOT_REPLAY_PREAMBLE_NORMAL = `${ABORT_TRUNCATED_CONTROL_STRING}${buildSnapshotReplayPrologue(
  { targetAlternateScreen: false, paneOnAlternateScreen: false }
)}`
export const SNAPSHOT_REPLAY_PREAMBLE_ALT = `${ABORT_TRUNCATED_CONTROL_STRING}${buildSnapshotReplayPrologue(
  { targetAlternateScreen: true, paneOnAlternateScreen: false }
)}`

export type ParityMainSnapshot = {
  data: string
  scrollbackAnsi?: string
  cols: number
  rows: number
  seq: number
  alternateScreen: boolean
  pendingDeliveryStartSeq?: number
  /** Write the hidden stream’s incomplete escape last, after post-replay resets (Bug E). */
  pendingEscapeTailAnsi?: string
}

/** Mirror HeadlessEmulator snapshot composition and MioRuntime normal/alt separation; renderer fuzz cannot import main/daemon sources. */
export function buildParityMainBufferSnapshot(
  parity: ParityTerminal,
  seq: number,
  opts: {
    pendingDeliveryStartSeq?: number
    scrollbackRows?: number
    /** The hidden byte stream's trailing incomplete escape, exactly as the
     *  emulator's ingest tracker would have accumulated it. */
    pendingEscapeTail?: string
  } = {}
): ParityMainSnapshot {
  const { terminal } = parity
  const alternateScreen = terminal.buffer.active.type === 'alternate'
  const scrollback = opts.scrollbackRows ?? DESKTOP_TERMINAL_SCROLLBACK_ROWS_DEFAULT
  // Match production absolute-cursor and DECSC epilogues.
  let snapshotAnsi = serializeWithAbsoluteCursor(
    parity.serializeAddon,
    terminal,
    { scrollback },
    readSavedCursorRegister(terminal)
  )
  let scrollbackAnsi: string | undefined
  if (alternateScreen) {
    // Production separates normal history from the active alt frame; rehydrateSequences owns the switch.
    const marker = '\x1b[?1049h'
    const start = snapshotAnsi.lastIndexOf(marker)
    if (start !== -1) {
      scrollbackAnsi = snapshotAnsi.slice(0, start)
      snapshotAnsi = snapshotAnsi.slice(start + marker.length)
    }
  }
  const seqs: string[] = []
  if (alternateScreen) {
    seqs.push('\x1b[0m\x1b[?1049h')
  }
  if (terminal.modes.bracketedPasteMode) {
    seqs.push('\x1b[?2004h')
  }
  // Match getModes: applicationCursor is false on alt, so alt snapshots omit ?1h.
  if (!alternateScreen && terminal.modes.applicationCursorKeysMode) {
    seqs.push('\x1b[?1h')
  }
  // Mouse reporting affects input encoding, not rendered output; omit it from visual parity.
  const snapshot: ParityMainSnapshot = {
    data: seqs.join('') + snapshotAnsi,
    cols: terminal.cols,
    rows: terminal.rows,
    seq,
    alternateScreen,
    ...(scrollbackAnsi !== undefined ? { scrollbackAnsi } : {})
  }
  if (opts.pendingDeliveryStartSeq !== undefined) {
    snapshot.pendingDeliveryStartSeq = opts.pendingDeliveryStartSeq
  }
  if (opts.pendingEscapeTail) {
    snapshot.pendingEscapeTailAnsi = opts.pendingEscapeTail
  }
  return snapshot
}
