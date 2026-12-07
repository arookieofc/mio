import type { WslHostService } from './wsl-host-service'
import type { WslHostPhoneGate } from './wsl-host-phone-reach'

let instance: WslHostService | null = null

/** Null where WSL hosts cannot exist (not Windows, no e2e fake). */
export function getWslHostService(): WslHostService | null {
  return instance
}

const statusListeners = new Set<() => void>()

/** Statuses of whichever service is installed, now or later. */
export function onWslHostStatusesChanged(listener: () => void): () => void {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

let phoneGate: WslHostPhoneGate | null = null

/** Null wherever the service is. */
export function getWslHostPhoneGate(): WslHostPhoneGate | null {
  return phoneGate
}
