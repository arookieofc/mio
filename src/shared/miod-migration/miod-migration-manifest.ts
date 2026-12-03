import type { FolderWorkspace } from '../folder-workspaces/folder-workspace-types'
import type { Automation } from '../automations/automation-definition'
import type { AutomationRun } from '../automations/history/automation-run'
import type { MiodMigrationManifestVersion } from './miod-migration-manifest-validation'
import type { ProjectGroup } from '../project/groups/project-group-types'
import type { Repo } from '../repository/repo-types'
import type { SparsePreset } from '../worktree/create-types'
import type { WorkspaceLineage, WorktreeLineage } from '../worktree/lineage-types'
import type { WorktreeMeta } from '../worktree/meta-types'
import type { RetiredNameRegistry } from '../worktree/naming/retired-name-registry'
import type { WorkspaceSessionState } from '../workspace-session/workspace-session-state-types'
import type { MiodMigrationClientStatePayload } from './miod-migration-client-state'
import type {
  MiodMigrationSnapshotUploadState,
  MiodMigrationTerminalScrollbackSnapshot
} from './miod-migration-scrollback'
import type { MiodMigrationBlobUploadState } from './miod-migration-blob-transfer'

import { isRecord } from './miod-migration-manifest-fields'

/** The relay-era SSH source: on the wire it never carries `kind` (see miod-migration-source-kind). */
export type MiodMigrationSshManifestSource = {
  sshTargetId: string
  sshTargetGeneration: number | null
  targetLabel: string
}

/** Explicit desktop WSL project scope prevents destination path inference; generation orders delta moves. */
export type MiodMigrationLocalWslManifestSource = {
  kind: 'local-wsl'
  distro: string
  /** The distro's registry id, when known: a re-registered distro of the same name is another one. */
  distroGuid?: string
  scopeRepoIds: string[]
  scopeFolderWorkspaceIds: string[]
  generation: number
}

export type MiodMigrationManifestSource =
  | MiodMigrationSshManifestSource
  | MiodMigrationLocalWslManifestSource

export type MiodMigrationCatalogPayload = {
  repositories: Repo[]
  projectGroups: ProjectGroup[]
  folderWorkspaces: FolderWorkspace[]
  dormantState?: MiodMigrationDormantStatePayload
}

export type MiodMigrationDormantWorktreeMeta = {
  sourceKey: string
  worktreeId: string
  meta: WorktreeMeta
}

export type MiodMigrationDormantWorktreeLineage = {
  sourceKey: string
  worktreeId: string
  lineage: WorktreeLineage
}

export type MiodMigrationDormantWorkspaceLineage = {
  sourceKey: string
  childWorkspaceKey: string
  lineage: WorkspaceLineage
}

export type MiodMigrationDormantRetiredNames = {
  repoId: string
  registry: RetiredNameRegistry
}

export type MiodMigrationDormantRetirementNamespace = {
  sourceNamespaceKeys: string[]
  namespaceKey: string
  registry: RetiredNameRegistry
}

export type MiodMigrationAutomationRunHistoryRef = {
  sha256: string
  byteLength: number
}

export type MiodMigrationDormantStatePayload = {
  version: 1
  worktreeMeta: MiodMigrationDormantWorktreeMeta[]
  worktreeLineage: MiodMigrationDormantWorktreeLineage[]
  workspaceLineage: MiodMigrationDormantWorkspaceLineage[]
  sparsePresets: SparsePreset[]
  retiredWorktreeNames: MiodMigrationDormantRetiredNames[]
  retiredWorktreeNamespaces: MiodMigrationDormantRetirementNamespace[]
  workspaceSession?: WorkspaceSessionState
  terminalScrollbackSnapshots?: MiodMigrationTerminalScrollbackSnapshot[]
  automations?: Automation[]
  /** Inline runs, as older desktops send them; never alongside `automationRunHistory`. */
  automationRuns?: AutomationRun[]
  /** Digest of the runs sent as an `automation-run-history` blob, so history never bounds the manifest. */
  automationRunHistory?: MiodMigrationAutomationRunHistoryRef
  /** Client-owned durable intent projected to the destination authority. */
  clientState?: MiodMigrationClientStatePayload
}

export type MiodMigrationManifest = {
  version: MiodMigrationManifestVersion
  migrationId: string
  createdAt: string
  source: MiodMigrationManifestSource
  payload: MiodMigrationCatalogPayload
  /** Destination runtime identity used to re-key desktop routing after commit. */
  destinationEnvironmentId?: string
  manifestSha256: string
}

export type MiodMigrationImportReceipt = {
  version: MiodMigrationManifestVersion
  migrationId: string
  manifestSha256: string
  source: MiodMigrationManifestSource
  importedAt: string
  repositoryIds: string[]
  projectGroupIds: string[]
  folderWorkspaceIds: string[]
}

export type MiodMigrationStagedCatalog = {
  version: MiodMigrationManifestVersion
  manifest: MiodMigrationManifest
  stagedAt: string
}

export type MiodMigrationCatalogState =
  | {
      state: 'absent'
      migrationId: string
      manifestSha256: string
    }
  | {
      state: 'staged'
      migrationId: string
      manifestSha256: string
      stagedAt: string
      snapshotUploads?: MiodMigrationSnapshotUploadState[]
      /** Blobs staged so far; absent from hosts without the blob channel. */
      blobUploads?: MiodMigrationBlobUploadState[]
    }
  | {
      state: 'committed'
      migrationId: string
      manifestSha256: string
      receipt: MiodMigrationImportReceipt
    }

export type MiodMigrationCatalogAbortResult = MiodMigrationCatalogState & {
  aborted: boolean
  durableAbsent?: true
}

export type MiodMigrationCatalogReference = Pick<
  MiodMigrationManifest,
  'migrationId' | 'manifestSha256'
>

/** An abort by reference: no receipt, since an evicted one is rebuilt only from the manifest. */
export type MiodMigrationCatalogReferenceAbortResult = MiodMigrationCatalogReference & {
  state: 'absent' | 'committed'
  aborted: boolean
  durableAbsent?: true
  /** The receipt was flushed before this answer; older hosts never send it. */
  durableCommitted?: true
}

export function miodMigrationManifestHashInput(
  manifest: Omit<MiodMigrationManifest, 'manifestSha256'>
): string {
  return serializeMiodMigrationValue(manifest)
}

export function serializeMiodMigrationValue(value: unknown): string {
  return JSON.stringify(canonicalizeJsonValue(value))
}

function canonicalizeJsonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJsonValue)
  }
  if (!isRecord(value)) {
    return value
  }
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, entry]) => [key, canonicalizeJsonValue(entry)])
  )
}
