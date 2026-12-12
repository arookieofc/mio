/** Activate under a durable host fence/journal only after candidate readiness. Recover the incumbent only with safe profile state; retain changed state/snapshot for explicit recovery. */
import { logMiodActivationOutcome } from '../activation/miod-activation-outcome-log'
import { join } from 'node:path'
import type { MiodHostTransport } from './miod-host-transport'
import type { MiodUpdateForce } from '../activation/miod-update-plan'
import { MIOD_INSTALL_MODEL } from './remote-install-model'
import { computeRemoteInstallDir, readLocalFullVersion } from './remote-versioned-install'
import { readMiodActivationRecord } from '../activation/miod-activation-record-store'
import type { MiodActivationRecord } from '../activation/miod-activation-record'
import type { MiodActivationVerdict } from '../activation/miod-activation-gate'
import type { MiodTerminalCensus } from '../../../shared/remote-runtime/miod-lifecycle/miod-terminal-census'
import type { RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'
import { installMiodBundle } from './miod-remote-install'
import type { InstallLockWait } from './remote-install-lock'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import type { NodeRuntimeTarget } from '../../../shared/node-runtime/node-runtime-pin'
import { MIOD_STARTUP_READINESS_TIMEOUT_MS } from '../../../shared/remote-runtime/miod-distribution/miod-profile-preflight'
import { materializeMiodArtifact } from '../../miod/artifact-slots/miod-artifact-materializer'
import { readMiodBundleTarget } from './miod-deployment-target'
import { resolveMiodRuntimeTarget } from '../lifecycle/miod-runtime-target'
import {
  miodNodeRuntimeInstallOptions,
  type NodeRuntimeDownloadBudget
} from './miod-node-runtime-install-options'
import {
  miodActivationFenceExists,
  resolveMiodActivationReadinessTimeout,
  withMiodActivationLock
} from '../activation/miod-activation-lock'
import { activateInstalledMiod } from '../activation/miod-installed-activation'
import { miodActivationFenceRefusal } from '../activation/miod-activation-fence-hold'

export type MiodDeployOptions = {
  conn: MiodHostTransport
  host: RemoteHostPlatform
  remoteHome: string
  /** An already assembled bundle; otherwise materialize the packaged template for this host. */
  localMiodDir?: string
  /** The bundle's runtime target; read from `localMiodDir` or probed when absent. */
  target?: NodeRuntimeTarget
  /** Where the pinned runtime archive is cached; defaults beside the miod artifact cache. */
  runtimeCacheRoot?: string
  nodePath: string
  userDataDir: string
  bindHost: string
  port: number
  /** Caller supplies a protocol-aware census; unanswered host evidence must never become zero live terminals. */
  census: MiodTerminalCensus
  /** Bind census to its incumbent record; a changed locked record makes earlier counts unverifiable. */
  censusRecord?: MiodActivationRecord
  /** WSL only: the record and fence this connect read moments ago; skips the same pre-upload reads. */
  preRead?: { record: MiodActivationRecord; fenceOpen: boolean }
  /** WSL only: a same-version deploy skips its fence; the caller's wake re-checks under its own. */
  sameVersionFencedByCaller?: boolean
  /** Recount under fence just before stopping the same incumbent; uploads may outdate initial counts and failures stay unverifiable. */
  recountCensus: () => Promise<MiodTerminalCensus>
  /** Best-effort reopen when incumbent keeps serving; admission also expires server-side. */
  releaseIncumbentAdmission: () => Promise<void>
  force?: MiodUpdateForce
  /** The Mio app version activating, recorded so an older client never downgrades the host. */
  appVersion?: string
  /** Reapply version policy under lock because peer activation/stop may land during upload. */
  admitRecord?: (record: MiodActivationRecord, candidateVersion: string) => string | null
  readinessTimeoutMs?: number
  /** WSL only; SSH hosts always re-hash the runtime (see `installMiodBundle`). */
  recordedNodeRuntimeProbe?: boolean
  /** WSL only: bounded Node runtime downloads; SSH keeps the default timing. */
  nodeRuntimeDownload?: NodeRuntimeDownloadBudget
  /** WSL only: the host is a distro on this machine (see `installMiodBundle`). */
  localWslHost?: boolean
  /** Another install holds this version's lock; lets the UI say what the connect waits for. */
  onInstallLockWait?: (wait: InstallLockWait | null) => void
  onInstalled?: () => void
  now?: () => Date
  sleep?: (ms: number) => Promise<void>
  signal?: AbortSignal
}

export type MiodDeployResult =
  | { outcome: 'installed-and-activated'; fullVersion: string; verdict: MiodActivationVerdict }
  | { outcome: 'already-active'; fullVersion: string }
  | {
      outcome: 'installed-not-activated'
      fullVersion: string
      code: string
      reason: string
      /** The candidate's own preflight or launch check failed; a deferral never sets this. */
      startCheckFailed?: true
      /** This deploy uploaded the slot rather than finding it already installed. */
      freshlyInstalled?: true
      /** Full force may pass this uncounted-census deferral once the candidate proves no daemon. */
      forceable?: true
    }

export async function deployMiod(
  input: MiodDeployOptions,
  retryClearedFence = true
): Promise<MiodDeployResult> {
  const target =
    input.target ??
    (input.localMiodDir
      ? await readMiodBundleTarget(input.localMiodDir)
      : await resolveMiodRuntimeTarget(input))
  const runtimeCacheRoot =
    input.runtimeCacheRoot ?? join(getAppEnvironment().getPath('userData'), 'miod-artifacts')
  const options = {
    ...input,
    target,
    readinessTimeoutMs: resolveMiodActivationReadinessTimeout(
      input.readinessTimeoutMs,
      MIOD_STARTUP_READINESS_TIMEOUT_MS
    ),
    ...miodNodeRuntimeInstallOptions(target, runtimeCacheRoot, input),
    localMiodDir:
      input.localMiodDir ?? (await materializeMiodArtifact(target, { signal: input.signal }))
  }
  const fullVersion = await readLocalFullVersion(options.localMiodDir)
  const remoteDir = computeRemoteInstallDir(MIOD_INSTALL_MODEL, options.remoteHome, fullVersion)
  const held = async (): Promise<MiodDeployResult> => {
    const { cleared, ...refusal } = await miodActivationFenceRefusal(options, 'update')
    // Retry one cleared abandoned fence; repeated abandonment must surface to the caller.
    if (cleared && retryClearedFence) {
      return deployMiod(
        {
          ...input,
          preRead: undefined,
          sameVersionFencedByCaller: undefined,
          target,
          localMiodDir: options.localMiodDir
        },
        false
      )
    }
    return { outcome: 'installed-not-activated', fullVersion, ...refusal }
  }
  // Refuse before upload, then re-read both admission inputs under fence.
  const preUploadRecord = options.preRead?.record ?? (await readMiodActivationRecord(options))
  const censusRecord = options.censusRecord ?? preUploadRecord
  // An unanswered probe only skips this shortcut; lock acquisition still arbitrates.
  if (
    !options.preRead?.fenceOpen &&
    (await miodActivationFenceExists(options).catch(() => false))
  ) {
    return held()
  }

  const installed = await installMiodBundle(options, fullVersion, remoteDir)
  options.onInstalled?.()
  if (options.sameVersionFencedByCaller && preUploadRecord.active === fullVersion) {
    return { outcome: 'already-active', fullVersion }
  }

  const result = await logMiodActivationOutcome(
    `update to ${fullVersion}`,
    () =>
      withMiodActivationLock(
        options,
        (lock) => activateInstalledMiod({ ...options, censusRecord }, fullVersion, remoteDir, lock),
        held
      ),
    ['installed-and-activated', 'already-active']
  )
  return installed === 'uploaded' && result.outcome === 'installed-not-activated'
    ? { ...result, freshlyInstalled: true }
    : result
}
