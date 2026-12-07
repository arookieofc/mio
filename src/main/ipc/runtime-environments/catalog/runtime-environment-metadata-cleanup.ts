import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AtomicSnapshotWriter } from '../../../persistence/atomic-snapshot-writer'
import { RelayedPhoneServers } from '../../../runtime/mobile-desktop-relay/relayed-phone-servers'

/** The desktop creation-history writer is gone; this only scrubs its leftover per-environment keys. */
async function forgetChatCreationHistory(
  userDataPath: string,
  environmentId: string
): Promise<void> {
  const file = join(userDataPath, 'desktop-chat-creation-history.json')
  let saved: unknown
  try {
    saved = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return
  }
  if (!saved || typeof saved !== 'object' || !(environmentId in saved)) {
    return
  }
  delete (saved as Record<string, unknown>)[environmentId]
  await new AtomicSnapshotWriter(() => file, { fileMode: 0o600, skipUnchanged: true }).write(() =>
    JSON.stringify(saved)
  )
}

/** Per-environment files that outlive the saved record otherwise; failures must not undo the removal. */
export async function forgetEnvironmentMetadata(
  userDataPath: string,
  environmentId: string
): Promise<void> {
  try {
    await new RelayedPhoneServers(userDataPath).set(environmentId, false)
  } catch (error) {
    console.warn('[runtime-environments] Could not forget relayed phones:', error)
  }
  try {
    await forgetChatCreationHistory(userDataPath, environmentId)
  } catch (error) {
    console.warn('[runtime-environments] Could not forget chat creation history:', error)
  }
}
