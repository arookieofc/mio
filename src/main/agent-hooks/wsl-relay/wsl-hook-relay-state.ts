import type { SshChannelMultiplexer } from '../../ssh/protocol/ssh-channel-multiplexer'

export type WslRelayGuestInstallState = {
  distro: string
  mux?: SshChannelMultiplexer
  guestHome?: string
  codexHomePath?: string
  claudeAgentViewDir?: string
  claudeConfigDir?: string
  opencodeOverlayDir?: string
  opencode2OverlayDir?: string
  piAgentDir?: string
  ompStatusExtension?: string
  launchKinds?: Set<'pi' | 'omp'>
  installation?: Promise<void>
  lastInstallAt?: number
  lastOpenCodeSettings?: string
  // Failed attempts throttle retries without claiming the guest accepted those settings.
  lastAttemptOpenCodeSettings?: string
  lastInstallMux?: SshChannelMultiplexer
}

export type WslRelayDistroState = WslRelayGuestInstallState & {
  phase: 'starting' | 'running' | 'failed'
  child?: { kill: () => void }
  guestEndpointFilePath?: string
  launchKinds: NonNullable<WslRelayGuestInstallState['launchKinds']>
  startup?: Promise<void>
  failures: number
  cooldownUntil: number
  connectedAt?: number
  restartTimer?: ReturnType<typeof setTimeout>
  reinstallTimer?: ReturnType<typeof setTimeout>
}

/** The config a relay served, kept across a stopped-distro drop so its restart brings it all back. */
export type WslRelayRestartSetup = Pick<
  WslRelayDistroState,
  | 'codexHomePath'
  | 'claudeAgentViewDir'
  | 'claudeConfigDir'
  | 'opencodeOverlayDir'
  | 'opencode2OverlayDir'
  | 'piAgentDir'
  | 'ompStatusExtension'
> & { launchKinds: readonly ('pi' | 'omp')[] }
