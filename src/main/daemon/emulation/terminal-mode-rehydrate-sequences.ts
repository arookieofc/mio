import type { TerminalModes } from '../protocol/terminal-modes'
import { RESET_GRAPHIC_RENDITION } from '../../../shared/terminal/protocol/input-modes/terminal-mode-reset-profiles'
import { buildMouseEncodingRestoreSequence } from '../../../shared/terminal/protocol/input-modes/terminal-mouse-encoding'

const MOUSE_TRACKING_ENABLE_SEQUENCES = new Map<TerminalModes['mouseTrackingMode'], string>([
  ['x10', '\x1b[?9h'],
  ['vt200', '\x1b[?1000h'],
  ['drag', '\x1b[?1002h'],
  ['any', '\x1b[?1003h']
])

export function buildMouseModeRestoreSequences(
  modes: TerminalModes,
  { resetDefaultEncoding = false }: { resetDefaultEncoding?: boolean } = {}
): string {
  const trackingMode = modes.mouseTracking ? (modes.mouseTrackingMode ?? 'vt200') : 'none'
  const tracking = MOUSE_TRACKING_ENABLE_SEQUENCES.get(trackingMode) ?? ''
  // Mouse encoding is independent of tracking and must survive even when reporting is off.
  const encoding = buildMouseEncodingRestoreSequence(
    modes.sgrMousePixelsMode ? 'sgr-pixels' : modes.sgrMouseMode ? 'sgr' : 'default'
  )
  return `${tracking}${encoding || (resetDefaultEncoding && trackingMode !== 'none' ? '\x1b[?1006l' : '')}`
}

// Restore kitty flags separately after screen switches, which swap their state.
export function buildRehydrateSequences(modes: TerminalModes): string {
  const seqs: string[] = []
  if (modes.alternateScreen) {
    // The alternate buffer assumes default SGR; normal-buffer replay may leave a different pen active.
    seqs.push(`${RESET_GRAPHIC_RENDITION}\x1b[?1049h`)
  }
  if (modes.bracketedPaste) {
    seqs.push('\x1b[?2004h')
  }
  if (modes.applicationCursor) {
    seqs.push('\x1b[?1h')
  }
  // Input mirrors consume XTMODKEYS to preserve modified Enter; xterm ignores it.
  if (modes.modifyOtherKeys !== undefined) {
    seqs.push(`\x1b[>4;${modes.modifyOtherKeys}m`)
  }
  seqs.push(buildMouseModeRestoreSequences(modes, { resetDefaultEncoding: true }))
  return seqs.join('')
}
