import { findMagpieBinary, type MagpieDiscoveryOptions } from './magpie-discovery'

let magpieAccountAuthority = false

/**
 * Returns true when Magpie is confirmed installed on this host, so host agent launches use
 * system defaults where Magpie manages routing instead of legacy per-account home overrides.
 */
export function isMagpieAccountAuthorityActive(): boolean {
  return magpieAccountAuthority
}

export function setMagpieAccountAuthority(active: boolean): void {
  magpieAccountAuthority = active
}

export async function refreshMagpieAccountAuthority(
  options?: MagpieDiscoveryOptions
): Promise<boolean> {
  try {
    const binary = await findMagpieBinary(options)
    magpieAccountAuthority = binary !== null
  } catch {
    magpieAccountAuthority = false
  }
  return magpieAccountAuthority
}

export function resetMagpieAccountAuthorityForTests(): void {
  magpieAccountAuthority = false
}
