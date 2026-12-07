import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { AtomicSnapshotWriter } from '../../../persistence/atomic-snapshot-writer'
import { RelayedPhoneServers } from '../../../runtime/mobile-desktop-relay/relayed-phone-servers'

/** The desktop creation-history writer is gone; this only scrubs its leftover per-environment keys. */
async function forgetChatCreationHistory(
  userDataPath: string,
  environmentId: string
): Promise<void> {
  const file = join(userDataPath, 'desktop-chat-creation-history.json')
  let entries: [string, unknown][]
  try {
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return
    }
    entries = Object.entries(parsed)
  } catch {
    return
  }
  if (!entries.some(([key]) => key === environmentId)) {
    return
  }
  const saved = Object.fromEntries(entries.filter(([key]) => key !== environmentId))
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
