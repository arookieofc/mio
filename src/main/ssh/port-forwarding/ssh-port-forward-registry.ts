import type {
  EnrichedDetectedPort,
  PortForwardEntry,
  UnrestoredPortForward
} from '../../../shared/remote-runtime/ssh/ssh-types'
import { SshTargetManagementUnservedError } from '../targets/ssh-target-registry'

export type SshPortForwardHandlers = {
  addPortForward: (args: {
    targetId: string
    localPort: number
    remoteHost: string
    remotePort: number
    label?: string
  }) => Promise<PortForwardEntry>
  ensurePortForward: (args: {
    targetId: string
    remotePort: number
  }) => Promise<{ entry: PortForwardEntry; created: boolean }>
  updatePortForward: (args: {
    id: string
    targetId: string
    localPort: number
    remoteHost: string
    remotePort: number
    label?: string
  }) => Promise<PortForwardEntry>
  removePortForward: (args: { id: string }) => Promise<PortForwardEntry | null>
  listPortForwards: (args?: { targetId?: string }) => Promise<PortForwardEntry[]>
  listUnrestoredPortForwards: (args: { targetId: string }) => Promise<UnrestoredPortForward[]>
  removeSavedPortForward: (args: {
    targetId: string
    localPort: number
    remoteHost: string
    remotePort: number
  }) => Promise<void>
  listDetectedPorts: (args: { targetId: string }) => Promise<EnrichedDetectedPort[]>
}

let registeredHandlers: SshPortForwardHandlers | null = null

export function setSshPortForwardHandlers(handlers: SshPortForwardHandlers | null): void {
  registeredHandlers = handlers
}

export function getRegisteredSshPortForwardHandlers(): SshPortForwardHandlers {
  if (!registeredHandlers) {
    throw new SshTargetManagementUnservedError()
  }
  return registeredHandlers
}
