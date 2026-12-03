import type {
  MiodDeltaMovePreview,
  MiodDeltaMoveResult,
  MiodManagedCancelStopResult,
  MiodManagedConversionResult,
  MiodManagedDeployResult,
  MiodManagedForgetResult,
  MiodManagedPastLiveTerminals,
  MiodManagedPendingMigrationRow,
  MiodManagedRecoveryResult,
  MiodManagedRestartResult,
  MiodManagedStaleLockReclaimRequest,
  MiodManagedStaleLockReclaimResult,
  MiodManagedRollbackResult,
  MiodManagedRuntimeStatus,
  MiodManagedStopResult
} from '../../../remote-runtime/miod-lifecycle/miod-managed-runtime'

import type { PublicKnownRuntimeEnvironment } from '../../../remote-runtime/host-catalog/runtime-environments'

import type {
  RuntimeSshAccessLinkRequest,
  RuntimeSshAccessUnlinkRequest
} from '../../../remote-runtime/host-catalog/runtime-ssh-access'

export type ManagedMiodPreloadApi = {
  deploy: (args: {
    name: string
    sshTargetId: string
    force?: boolean
  }) => Promise<MiodManagedDeployResult>
  getStatus: (args: { selector: string }) => Promise<MiodManagedRuntimeStatus>
  update: (args: {
    selector: string
    force?: boolean
    pastLiveTerminals?: MiodManagedPastLiveTerminals
  }) => Promise<MiodManagedDeployResult>
  rollback: (args: { selector: string }) => Promise<MiodManagedRollbackResult>
  recover: (args: {
    selector: string
    /** Restore the snapshot over state a rejected build changed; see MIOD_RECOVERY_CHANGED_STATE_CODE. */
    acceptChangedState?: boolean
  }) => Promise<MiodManagedRecoveryResult>
  /** Restarts from this client's SSH session; refused while terminals run. */
  restart: (args: { selector: string }) => Promise<MiodManagedRestartResult>
  /** Without `yes`, only reports whether the host's instance lock may be cleared. */
  reclaimStaleLock: (
    args: { selector: string } & MiodManagedStaleLockReclaimRequest
  ) => Promise<MiodManagedStaleLockReclaimResult>
  stop: (args: { selector: string }) => Promise<MiodManagedStopResult>
  cancelStop: (args: { selector: string }) => Promise<MiodManagedCancelStopResult>
  forget: (args: { selector: string }) => Promise<MiodManagedForgetResult>
  linkSshAccess: (args: RuntimeSshAccessLinkRequest) => Promise<PublicKnownRuntimeEnvironment>
  unlinkSshAccess: (args: RuntimeSshAccessUnlinkRequest) => Promise<PublicKnownRuntimeEnvironment>
  convertSshHost: (args: {
    sshTargetId: string
    name: string
  }) => Promise<MiodManagedConversionResult>
  listPendingMigrations: () => Promise<MiodManagedPendingMigrationRow[]>
  previewDeltaMove: (args: { sshTargetId: string }) => Promise<MiodDeltaMovePreview>
  moveDelta: (args: { sshTargetId: string }) => Promise<MiodDeltaMoveResult>
  keepServerVersion: (args: { sshTargetId: string }) => Promise<void>
  /** "Move anyway": the next connect leaves what can't move on this desktop. */
  allowMoveLeavingBehind: (args: { sshTargetId: string }) => Promise<void>
}
