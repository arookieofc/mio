// Remember failures only for this session so restarting retries once.
export type MiodUpdateFailureHost = { kind: 'ssh' | 'wsl'; id: string }

export type MiodUpdateFailure = { code: string; reason: string }

const failedThisLaunch = new Map<string, MiodUpdateFailure>()

function key(host: MiodUpdateFailureHost): string {
  return `${host.kind}:${host.id}`
}

export function recordMiodUpdateFailedThisLaunch(
  host: MiodUpdateFailureHost,
  failure: MiodUpdateFailure
): void {
  failedThisLaunch.set(key(host), failure)
}

export function miodUpdateFailureThisLaunch(host: MiodUpdateFailureHost): MiodUpdateFailure | null {
  return failedThisLaunch.get(key(host)) ?? null
}

export function miodUpdateFailedThisLaunch(host: MiodUpdateFailureHost): boolean {
  return failedThisLaunch.has(key(host))
}

export function clearMiodUpdateFailedThisLaunch(host: MiodUpdateFailureHost): void {
  failedThisLaunch.delete(key(host))
}
