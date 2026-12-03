// Whether a bot's Mio Cloud features wait on this window's Mio sign-in.
import { useAppStore } from '@/store'
import { useBotHostConnectorStatus } from '@/lib/bot-catalog'
import { mioCloudNeedsSignIn } from '../../../../shared/bots/host-mio-sign-in'
import type { MioProfileAuthStatus } from '../../../../shared/mio-profiles/mio-profiles'
import {
  LOCAL_EXECUTION_HOST_ID,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'

function signedOut(status: MioProfileAuthStatus | null): boolean {
  return status?.state === 'local' || status?.state === 'reconnect-required'
}

/** `useMioCloudSignedOut` for code outside React. */
export function readMioCloudSignedOut(hostId: ExecutionHostId = LOCAL_EXECUTION_HOST_ID): boolean {
  return (
    hostId === LOCAL_EXECUTION_HOST_ID && signedOut(useAppStore.getState().mioProfileAuthStatus)
  )
}

/**
 * Whether Mio Cloud features of `hostId`'s bots wait on this window's sign-in. Only this computer's:
 * Sign in here signs in this desktop, never a paired server.
 */
export function useMioCloudSignedOut(hostId: ExecutionHostId = LOCAL_EXECUTION_HOST_ID): boolean {
  return useAppStore(
    (state) => hostId === LOCAL_EXECUTION_HOST_ID && signedOut(state.mioProfileAuthStatus)
  )
}

/**
 * Whether this computer's bots wait on its Mio sign-in: signed out, or signed in with a sign-in Mio
 * Cloud refuses (its bots.list connector status), which only signing in again fixes.
 */
export function useMioCloudNeedsSignIn(): boolean {
  const signedOut = useMioCloudSignedOut(LOCAL_EXECUTION_HOST_ID)
  const connector = useBotHostConnectorStatus(LOCAL_EXECUTION_HOST_ID)
  return signedOut || mioCloudNeedsSignIn(connector)
}
