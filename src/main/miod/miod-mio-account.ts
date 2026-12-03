import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { botAccountSwitchBlocker } from '../bots/bot-account-switch-blocker'
import { MioAccountService } from '../mio-profiles/mio-account-service'
import { flushUnsavedCloudSessions } from '../mio-profiles/cloud-session/profile-cloud-session-owner'
import { installMioServerSignIn, MioServerSignIn } from '../mio-profiles/mio-server-sign-in'
import { GoogleConnect, installGoogleConnect } from '../google/google-connect'
import type { BotController } from '../bots/bot-controller'
import type { ConnectorCloud } from '../connector-cloud/connector-cloud'
import type { MiodRelay } from './miod-relay'
import type { BackendServiceCleanup } from '../backend/service-composition'
import { miodServedProfileId } from './miod-served-profile'
import type * as MiodConnector from './miod-connector'
import { scheduleTeamPolicyRefresh } from '../mio-profiles/cloud-auth/team-policy-refresh'

/** The daemon's relay host and its Mio account, which signs the relay in and out. */
export async function installMiodRelayAndAccount(
  runtime: Parameters<typeof installMiodMioAccount>[0],
  registerCleanup: (cleanup: BackendServiceCleanup) => void
): Promise<MiodRelay> {
  const { createMiodRelay } = await import('./miod-relay')
  const relay = createMiodRelay(registerCleanup)
  installMiodMioAccount(runtime, relay, registerCleanup)
  return relay
}

/** The daemon's connector host, loaded on first use like its relay. */
export async function installMiodConnectorHost(
  ...args: Parameters<typeof MiodConnector.installMiodConnector>
): Promise<ReturnType<typeof MiodConnector.installMiodConnector>> {
  const { installMiodConnector } = await import('./miod-connector')
  return installMiodConnector(...args)
}

/** miod's Mio account: signed in only through a client that relays the code, never a browser here. */
export function installMiodMioAccount(
  runtime: {
    bots: Pick<BotController, 'list'>
    serveMioProfile: (profileId: string) => void
    getConnectorCloud: () => Pick<
      ConnectorCloud,
      'accountChanged' | 'signOutStarted' | 'signOutFinished' | 'signedIn'
    > | null
  },
  relay: Pick<MiodRelay, 'accountChanged' | 'signOutStarted'>,
  registerCleanup: (cleanup: BackendServiceCleanup) => void,
  /** The profile miod serves, chosen at startup. */
  profileId = miodServedProfileId()
): void {
  if (profileId) {
    runtime.serveMioProfile(profileId)
  }
  const account = new MioAccountService({
    openBrowser: async () => {
      throw new Error(
        'This server has no browser. Sign it in from a paired client or `mio auth login`.'
      )
    },
    accountBoundLinks: botAccountSwitchBlocker({
      bots: () => runtime.bots,
      profileId: () => profileId
    }),
    // A sign-out or switch on this server stops its relay and connector at once, as on the desktop.
    hooks: {
      onAuthMutation: () => {
        relay.accountChanged()
        runtime.getConnectorCloud()?.accountChanged()
      },
      onSignedIn: () => runtime.getConnectorCloud()?.signedIn(),
      onBeforeSignOut: () => {
        relay.signOutStarted()
        runtime.getConnectorCloud()?.signOutStarted()
      },
      onAfterSignOut: () => runtime.getConnectorCloud()?.signOutFinished()
    }
  })
  const server = new MioServerSignIn({ account })
  installMioServerSignIn(server)
  server.startDailyRefresh()
  registerCleanup(scheduleTeamPolicyRefresh(account))
  // A rotation saved only in memory would be replayed after restart and end the session family.
  getAppEnvironment().onWillQuit(flushUnsavedCloudSessions)
  registerCleanup(() => installMioServerSignIn(null))
  // No browser here: Google sign-in prints its link and takes the pasted address, or a paired desktop's.
  installGoogleConnect(new GoogleConnect())
  registerCleanup(() => installGoogleConnect(null))
}
