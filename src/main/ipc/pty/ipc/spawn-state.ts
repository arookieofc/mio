import type { PaneSpawnOperation } from '../pane/pane-spawn-operation'
import type { SleepingAgentLaunchConfig } from '../../../../shared/agent-session/lifecycle/agent-session-resume'
import { type PtySpawnTiming, createPtySpawnTiming } from '../spawn/pty-spawn-timing'
import { createPtySpawnState, type PtySpawnState } from '../spawn/pty-spawn-state'
import { noCodexResumeLaunch, type CodexResumeLaunch } from '../host-env/codex-resume'
import type { StablePaneOwner } from '../pane/stable-owner'
import type { ReplacedPaneOwner } from '../pane/replaced-pane-owner'
import type { PtySpawnIpcArgs, PtySpawnIpcDeps } from './spawn-types'
import type { PaneAgentLaunch } from './spawn-agent-launch-end'

export type PtyIpcSpawnState = PtySpawnState & {
  deps: PtySpawnIpcDeps
  args: PtySpawnIpcArgs
  spawnTiming: PtySpawnTiming
  earlyStablePaneOwner: StablePaneOwner | null
  earlyWorktreeId: string | undefined
  replacedPaneOwner: ReplacedPaneOwner | null
  paneSpawnOperation?: PaneSpawnOperation
  paneAgentLaunch: PaneAgentLaunch | null
  effectiveSessionId: string | undefined
  baseEnv: Record<string, string> | undefined
  effectiveLaunchConfig: SleepingAgentLaunchConfig | undefined
  preAllocatedHandle: string | null
  /** Leader handle this spawn allocated Agent Teams state for; must be released if the spawn is abandoned. */
  agentTeamsLeaderHandle: string | null
  agentTeamsEnvToDelete: string[] | undefined
  stablePaneKey: string | null
  verifiedLeafId: string | null
  legacySpawnPaneKey: { tabId: string; numericPaneId: string; paneKey: string } | null
  opaqueRemintedSpawnPaneKey: string | null
  migrationUnsupportedPaneKey: string | null
  reservationPaneKey: string | null
  validatedPaneKey: string | null
  validatedLeafId: string | null
  effectiveShellOverride: string | undefined
  nativeWindowsConptySpawn: boolean
  codexResumeLaunch: CodexResumeLaunch
  spawnEnv: Record<string, string> | undefined
  combinedEnvToDelete: string[] | undefined
  initiallyHidden: boolean
}

export function createPtyIpcSpawnState(
  deps: PtySpawnIpcDeps,
  args: PtySpawnIpcArgs
): PtyIpcSpawnState {
  return {
    deps,
    args,
    spawnTiming: createPtySpawnTiming(),
    ...createPtySpawnState(args),
    earlyStablePaneOwner: null,
    earlyWorktreeId: undefined,
    replacedPaneOwner: null,
    paneAgentLaunch: null,
    effectiveSessionId: undefined,
    baseEnv: undefined,
    effectiveLaunchConfig: undefined,
    preAllocatedHandle: null,
    agentTeamsLeaderHandle: null,
    agentTeamsEnvToDelete: undefined,
    stablePaneKey: null,
    verifiedLeafId: null,
    legacySpawnPaneKey: null,
    opaqueRemintedSpawnPaneKey: null,
    migrationUnsupportedPaneKey: null,
    reservationPaneKey: null,
    validatedPaneKey: null,
    validatedLeafId: null,
    effectiveShellOverride: undefined,
    nativeWindowsConptySpawn: false,
    codexResumeLaunch: noCodexResumeLaunch(undefined),
    spawnEnv: undefined,
    combinedEnvToDelete: undefined,
    initiallyHidden: false
  }
}
