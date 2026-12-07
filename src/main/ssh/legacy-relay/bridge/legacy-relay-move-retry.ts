/**
 * Finish a host move that waited on bridged relay terminals once the relay proves the last one
 * exited. Lost contact leaves panes unverifiable, so it never counts (#29626).
 * COMPAT(legacy-relay-bridge): revisit 2027-01-15.
 */
import type { LegacyRelayBridgeHost } from './legacy-relay-bridge-registry'
import type { LegacyRelayTargetBridge } from './legacy-relay-target-bridge'

/** Exits are keyed by bridge instance, so a replaced bridge's exit never counts for the next. */
export type MoveRetryBridge = Pick<LegacyRelayTargetBridge, 'snapshot'>

/** Bridges with a relay-proven exit since their last pane publication; disposed ones drop out. */
const exitedSincePublish = new WeakMap<MoveRetryBridge, string>()
let lastExitListener: ((targetId: string) => void) | null = null

export function noteBridgedExit(
  bridge: MoveRetryBridge,
  targetId: string,
  host: Pick<LegacyRelayBridgeHost, 'report'>
): void {
  exitedSincePublish.set(bridge, targetId)
  host.report(targetId, 'terminal_exited', 0)
}

/** `servesNone`: no pane is left, live or unverifiable, and no closed tab's stop is owed. */
export function settleBridgedExits(bridge: MoveRetryBridge, servesNone: () => boolean): void {
  const targetId = exitedSincePublish.get(bridge)
  exitedSincePublish.delete(bridge)
  if (targetId !== undefined && servesNone()) {
    lastExitListener?.(targetId)
  }
}
