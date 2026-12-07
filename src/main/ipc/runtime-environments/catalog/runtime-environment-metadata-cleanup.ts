import { desktopChatCreationHistory } from '../../../runtime/client/navigation/desktop-chat-creation-history'
import { RelayedPhoneServers } from '../../../runtime/mobile-desktop-relay/relayed-phone-servers'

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
    await desktopChatCreationHistory(userDataPath).removeEnvironment(environmentId)
  } catch (error) {
    console.warn('[runtime-environments] Could not forget chat creation history:', error)
  }
}
