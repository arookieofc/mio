import {
  GOOGLE_BOT_ACCOUNTS_RUNTIME_CAPABILITY,
  GOOGLE_CONNECT_RUNTIME_CAPABILITY,
  GOOGLE_CONNECTED_ANSWER_RUNTIME_CAPABILITY,
  GOOGLE_SETUP_NEW_APP_RUNTIME_CAPABILITY,
  GOOGLE_TRIGGERS_RUNTIME_CAPABILITY
} from '../../shared/google/google-connect-types'
import {
  createInstalledServiceSlot,
  type InstalledServiceSource
} from '../lib/installed-service-slot'
import type { GoogleConnect } from './google-connect'

export type GoogleConnectSource = InstalledServiceSource<GoogleConnect>

const googleConnect = createInstalledServiceSlot<GoogleConnect>()

/** One per host process; the runtime advertises google.connect only once installed. */
export function installGoogleConnect(connect: GoogleConnectSource | null): void {
  googleConnect.install(connect)
}

export function resolveGoogleConnect(): Promise<GoogleConnect | null> {
  return googleConnect.resolve()
}

export function googleRuntimeCapabilities(): string[] {
  return googleConnect.isInstalled()
    ? [
        GOOGLE_CONNECT_RUNTIME_CAPABILITY,
        GOOGLE_TRIGGERS_RUNTIME_CAPABILITY,
        GOOGLE_CONNECTED_ANSWER_RUNTIME_CAPABILITY,
        GOOGLE_SETUP_NEW_APP_RUNTIME_CAPABILITY,
        GOOGLE_BOT_ACCOUNTS_RUNTIME_CAPABILITY
      ]
    : []
}
