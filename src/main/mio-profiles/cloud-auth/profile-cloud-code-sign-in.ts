import type { ConnectCurrentMioProfileResult } from '../../../shared/mio-profiles/mio-profiles'
import type { MioCloudAuthConfig } from './profile-cloud-auth-config'
import { exchangeMioCloudAuthCode } from './profile-cloud-client'
import { beginCloudConnectAttempt } from './profile-cloud-connect-attempts'
import type { MioCloudAuthorizationCode } from './profile-cloud-pkce'
import { getCurrentMioProfileAuthStatus } from './profile-cloud-service'
import {
  commitExchangedCloudSession,
  type CloudSessionCommitGuards
} from '../cloud-session/profile-cloud-session-commit'
import { ensureActiveMioProfile } from '../profile-index-store'

/** Redeems a code whose browser leg ran on another device; the verifier never left this host. */
export async function signInCurrentMioProfileWithCode(
  userDataPath: string,
  config: MioCloudAuthConfig,
  code: MioCloudAuthorizationCode,
  guards: CloudSessionCommitGuards = {}
): Promise<ConnectCurrentMioProfileResult> {
  const active = ensureActiveMioProfile(userDataPath)
  const attempt = beginCloudConnectAttempt()
  const auth = () => getCurrentMioProfileAuthStatus(userDataPath)
  let exchange: Awaited<ReturnType<typeof exchangeMioCloudAuthCode>>
  try {
    exchange = await exchangeMioCloudAuthCode(config, {
      ...code,
      localProfileId: active.profile.id
    })
  } catch (error) {
    return {
      status: 'failed',
      auth: auth(),
      error: error instanceof Error ? error.message : String(error)
    }
  }
  const outcome = await commitExchangedCloudSession({
    config,
    profileId: active.profile.id,
    userDataPath,
    attempt,
    exchange,
    guards
  })
  if (outcome.status === 'cancelled') {
    return { status: 'cancelled', auth: auth() }
  }
  if (outcome.status === 'refused') {
    return { status: 'failed', auth: auth(), error: outcome.error }
  }
  return {
    status: 'connected',
    auth: auth(),
    activeProfileId: outcome.list.activeProfileId,
    profiles: outcome.list.profiles
  }
}
