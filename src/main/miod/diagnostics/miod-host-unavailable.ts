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

const UNAVAILABLE_BY_ERROR_NAME: Record<string, MiodHostUnavailableReason> = {
  MiodHostUnsupportedError: 'unsupported_host',
  MiodArtifactsUnavailableError: 'artifacts_unavailable',
  MiodRemoteLaunchUnsupportedError: 'unsupported_host',
  UnidentifiedHostLibcError: 'libc_unidentified',
  RemoteNodeRuntimeSelfTestError: 'runtime_self_test',
  RemoteNodeRuntimeNoexecError: 'runtime_noexec',
  RemoteWindowsBuildUnsupportedError: 'windows_build_unsupported',
  RemoteNodeRuntimeNoExtractorError: 'windows_no_extractor',
  RemoteNodeRuntimeSecurityModifiedError: 'security_software',
  MiodStdioBridgeUnavailableError: MIOD_TUNNEL_UNAVAILABLE_REASON,
  MiodWindowsLaunchRefusedError: 'unsupported_host',
  MiodWindowsCommandLineError: 'unsupported_host'
}

// Native preflight, PTY self-test and permanent Windows refusals repeat; transient races do not.
const UNAVAILABLE_BY_DEFERRAL_CODE: Record<string, MiodHostUnavailableReason> = {
  miod_candidate_preflight_failed: 'native_preflight',
  miod_activation_pty_self_test_failed: 'native_preflight',
  [MIOD_WINDOWS_LAUNCH_REFUSED_CODE]: 'unsupported_host',
  [MIOD_WINDOWS_COMMAND_LINE_UNSAFE_CODE]: 'unsupported_host'
}

// Reprobed on every connect, so fixing or upgrading the host needs no new Mio version.
const FIXABLE_ON_HOST: ReadonlySet<string> = new Set<MiodHostUnavailableReason>([
  'runtime_noexec',
  'windows_build_unsupported',
  'windows_no_extractor'
])

export function isMiodHostUnavailableFixableOnHost(reason: string): boolean {
  return FIXABLE_ON_HOST.has(reason)
}

export function miodCandidateLaunchFailureCode(error: unknown): string {
  const code = error instanceof Error && 'code' in error ? error.code : undefined
  return code === MIOD_WINDOWS_LAUNCH_REFUSED_CODE || code === MIOD_WINDOWS_COMMAND_LINE_UNSAFE_CODE
    ? code
    : 'miod_candidate_launch_failed'
}

export function classifyMiodHostUnavailable(failure: unknown): MiodHostUnavailableReason | null {
  if (failure instanceof Error) {
    return UNAVAILABLE_BY_ERROR_NAME[failure.name] ?? null
  }
  if (failure && typeof failure === 'object' && 'code' in failure) {
    const code = failure.code
    return typeof code === 'string' ? (UNAVAILABLE_BY_DEFERRAL_CODE[code] ?? null) : null
  }
  return null
}
