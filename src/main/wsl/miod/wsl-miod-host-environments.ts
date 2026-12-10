/** Map currently connected runtime IDs to WSL distros for desktop account shims; connection manager removes entries on close. */

const distrosByEnvironment = new Map<string, string>()
/** The capabilities the connected miod last reported; dropped on every (re)connect. */
const capabilitiesByEnvironment = new Map<string, readonly string[]>()

export function registerWslMiodHostEnvironment(environmentId: string, distro: string): void {
  distrosByEnvironment.set(environmentId, distro)
  // Reconnect may deploy a different build; discard cached capabilities.
  capabilitiesByEnvironment.delete(environmentId)
}

export function unregisterWslMiodHostEnvironment(environmentId: string, distro: string): void {
  if (distrosByEnvironment.get(environmentId) === distro) {
    distrosByEnvironment.delete(environmentId)
    capabilitiesByEnvironment.delete(environmentId)
  }
}

type WslMiodHostEnvironmentRef = { environmentId: string; distro: string }

/** Lists `next` while open; a closed connection (`next` null) unlists `previous`. */
export function trackWslMiodHostEnvironment(
  previous: WslMiodHostEnvironmentRef,
  next: WslMiodHostEnvironmentRef | null
): void {
  if (next) {
    registerWslMiodHostEnvironment(next.environmentId, next.distro)
  } else {
    unregisterWslMiodHostEnvironment(previous.environmentId, previous.distro)
  }
}
