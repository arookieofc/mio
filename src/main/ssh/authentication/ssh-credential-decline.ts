import {
  SSH_SIGN_IN_AWAITED_SUFFIX,
  SSH_SIGN_IN_CANCELLED_SUFFIX
} from '../../../shared/remote-runtime/ssh/ssh-sign-in-required-copy'

/** Suppress automatic prompts after decline until explicit connect; background status/tunnels/reconnects would otherwise reopen the modal repeatedly. */
// The declining attempt may try other methods; only later attempts are barred. awaitingSignIn records credentials not yet supplied this launch.
type SshCredentialDecline = { attempt: AbortSignal | undefined; awaitingSignIn: boolean }
const declinedTargets = new Map<string, SshCredentialDecline>()

export function recordSshCredentialDeclined(targetId: string, attempt?: AbortSignal): void {
  declinedTargets.set(targetId, { attempt, awaitingSignIn: false })
}

export function clearSshCredentialDeclined(targetId: string): void {
  declinedTargets.delete(targetId)
}

/** Omit `attempt` to ask whether a new connect may be started at all. */
export function isSshCredentialDeclined(targetId: string, attempt?: AbortSignal): boolean {
  const decline = declinedTargets.get(targetId)
  if (!decline) {
    return false
  }
  return attempt === undefined || decline.attempt !== attempt
}

/** Classify as needs-sign-in, never a transient reconnect failure. */
export function createSshCredentialDeclinedError(targetId: string, label: string): Error {
  const message =
    declinedTargets.get(targetId)?.awaitingSignIn === true
      ? `${label} ${SSH_SIGN_IN_AWAITED_SUFFIX}`
      : `SSH sign-in for ${label} ${SSH_SIGN_IN_CANCELLED_SUFFIX}`
  return Object.assign(new Error(message), { level: 'client-authentication' })
}
