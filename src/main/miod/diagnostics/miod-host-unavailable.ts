// Remember repeatable deployment refusals per app version; host-fixable settings must be reprobed.

export class MiodHostUnsupportedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MiodHostUnsupportedError'
  }
}

export class MiodArtifactsUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MiodArtifactsUnavailableError'
  }
}

export class MiodStdioBridgeUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MiodStdioBridgeUnavailableError'
  }
}

export const MIOD_TUNNEL_UNAVAILABLE_REASON = 'ssh_tunnel_unavailable'
export const MIOD_WINDOWS_LAUNCH_REFUSED_CODE = 'miod_windows_launch_refused'
export const MIOD_WINDOWS_COMMAND_LINE_UNSAFE_CODE = 'miod_windows_command_line_unsafe'

export type MiodHostUnavailableReason =
  | 'unsupported_host'
  | 'artifacts_unavailable'
  | 'libc_unidentified'
  | 'runtime_self_test'
  | 'runtime_noexec'
  | 'windows_build_unsupported'
  | 'windows_no_extractor'
  | 'security_software'
  | 'native_preflight'
  | typeof MIOD_TUNNEL_UNAVAILABLE_REASON

// Reprobed on every connect, so fixing or upgrading the host needs no new Mio version.

export function miodCandidateLaunchFailureCode(error: unknown): string {
  const code = error instanceof Error && 'code' in error ? error.code : undefined
  return code === MIOD_WINDOWS_LAUNCH_REFUSED_CODE || code === MIOD_WINDOWS_COMMAND_LINE_UNSAFE_CODE
    ? code
    : 'miod_candidate_launch_failed'
}
