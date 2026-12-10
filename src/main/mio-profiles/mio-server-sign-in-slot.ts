import {
  MIO_ACCOUNT_APPROVE_IN_BROWSER_RUNTIME_CAPABILITY,
  MIO_ACCOUNT_SERVER_SIGN_IN_RUNTIME_CAPABILITY
} from '../../shared/mio-account-runtime-capabilities'
import {
  createInstalledServiceSlot,
  type InstalledServiceSource
} from '../lib/installed-service-slot'
import type { MioServerSignIn } from './mio-server-sign-in'

export type MioServerSignInSource = InstalledServiceSource<MioServerSignIn>

const mioServerSignIn = createInstalledServiceSlot((instance: MioServerSignIn) =>
  instance.dispose()
)

/** One account per host process; the runtime advertises the capability only once installed. */
export function installMioServerSignIn(server: MioServerSignInSource | null): void {
  mioServerSignIn.install(server)
}

export function resolveMioServerSignIn(): Promise<MioServerSignIn | null> {
  return mioServerSignIn.resolve()
}

/** Only a host that installed its account sign-in can be signed in by a client. */
export function mioAccountRuntimeCapabilities(): string[] {
  return mioServerSignIn.isInstalled()
    ? [
        MIO_ACCOUNT_SERVER_SIGN_IN_RUNTIME_CAPABILITY,
        MIO_ACCOUNT_APPROVE_IN_BROWSER_RUNTIME_CAPABILITY
      ]
    : []
}
