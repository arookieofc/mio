import { getForkedChildEntryPath } from '../../worker-threads/forked-child-entry-path'

// miod resolves this literal beside miod.js; build-miod.mjs emits it from MIOD_CHILD_ENTRY_POINTS.
export const AI_VAULT_SERVICE_ENTRY_FILENAME = 'session-scanner-service-entry.js'

export function getAiVaultServiceEntryPath(): string {
  return getForkedChildEntryPath(AI_VAULT_SERVICE_ENTRY_FILENAME)
}
