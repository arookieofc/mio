import { formatSshUserDisconnectedMessage } from '../../../shared/remote-runtime/ssh/ssh-user-disconnect-message'

/** Session-only disconnect blocks every background dial until explicit connect; restart clears both SSH and managed-server disconnects together. */
const userDisconnectedTargets = new Set<string>()
export function isSshUserDisconnected(targetId: string): boolean {
  return userDisconnectedTargets.has(targetId)
}

export function markSshUserDisconnected(targetId: string): void {
  userDisconnectedTargets.add(targetId)
}

export function clearSshUserDisconnected(targetId: string): void {
  userDisconnectedTargets.delete(targetId)
}

/** Not an auth or transient failure: callers neither ask for a sign-in nor retry it. */
export function createSshUserDisconnectedError(label: string): Error {
  return Object.assign(new Error(formatSshUserDisconnectedMessage(label)), {
    code: 'ssh_user_disconnected'
  })
}
