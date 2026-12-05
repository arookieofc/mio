// No files move: prove rewritten paths identify the same objects before fencing anything.
import { MIOD_MIGRATION_LOCAL_WSL_SOURCE_RUNTIME_CAPABILITY } from '../../../../shared/remote-runtime/protocol/miod-runtime-capabilities'

export type WslMoveHostReadiness = 'ready' | 'update-host'

/** Older host templates must update before accepting WSL-source moves. */
export function wslMoveHostReadiness(capabilities: readonly string[]): WslMoveHostReadiness {
  return capabilities.includes(MIOD_MIGRATION_LOCAL_WSL_SOURCE_RUNTIME_CAPABILITY)
    ? 'ready'
    : 'update-host'
}
