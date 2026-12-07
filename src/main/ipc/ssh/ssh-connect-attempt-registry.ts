import type {
  DirectSshAuthority,
  SshConnectionState
} from '../../../shared/remote-runtime/ssh/ssh-types'
import { isCurrentSshProviderAuthority } from '../../ssh/connection/authority/ssh-provider-authority'

// Coalesce tab connects; disconnect must invalidate late continuations before replacement.
export type ConnectAttempt = {
  authority: DirectSshAuthority
  promise: Promise<SshConnectionState>
  /** A retry no user asked for, while `active`: no setup progress, and refusal keeps the host. */
  quiet?: QuietConnect
}

/** A user's connect joining the attempt clears `active`, making it an ordinary connect. */
export type QuietConnect = {
  active: boolean
  /** The attempt rotated its authority only once its move succeeded. */
  rotated: (authority: DirectSshAuthority) => void
}

export const connectInFlight = new Map<string, ConnectAttempt>()

export function isCurrentConnectAttempt(targetId: string, authority: DirectSshAuthority): boolean {
  return authority.targetId === targetId && isCurrentSshProviderAuthority(authority)
}
