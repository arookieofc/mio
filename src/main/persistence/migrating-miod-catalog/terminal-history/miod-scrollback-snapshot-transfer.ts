import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { MiodMigrationManifest } from '../../../../shared/miod-migration/miod-migration-manifest'
import {
  decodeMiodMigrationSnapshotChunk,
  type MiodMigrationSnapshotChunkRequest,
  type MiodMigrationSnapshotChunkResult,
  type MiodMigrationSnapshotUploadState,
  type MiodMigrationTerminalScrollbackSnapshot
} from '../../../../shared/miod-migration/miod-migration-scrollback'
import { syncDirectoryDurablySync } from '../../../filesystem/durable-file-write'
import {
  getTerminalScrollbackSnapshotPath,
  getTerminalScrollbackSnapshotRoot,
  type TerminalScrollbackSnapshotStorage
} from '../../../pty/scrollback/terminal-scrollback-snapshots'
import {
  appendMiodMigrationStagedChunk,
  ensureMiodMigrationDirectory,
  inspectMiodMigrationFinalFile,
  linkMiodMigrationStagedFile,
  miodMigrationFileMatches,
  miodMigrationStagedFileSize,
  miodMigrationStagingDirectory,
  pruneMiodMigrationStagingDirectories,
  removeMiodMigrationStagingDirectory,
  requireStagedMiodMigrationManifest
} from '../blob-transfer/miod-migration-staged-file'

/** Only the staged manifest's snapshots may receive chunks; retried ranges must match. */
export function stageMiodMigrationSnapshotChunk(args: {
  stagedManifest: MiodMigrationManifest | null
  storage: TerminalScrollbackSnapshotStorage
  request: MiodMigrationSnapshotChunkRequest
}): MiodMigrationSnapshotChunkResult {
  const manifest = requireStagedMiodMigrationManifest(
    args.stagedManifest,
    args.request,
    'miod_migration_snapshot_catalog_not_staged'
  )
  const descriptor = requireDescriptor(manifest, args.request.ref)
  const bytes = decodeMiodMigrationSnapshotChunk(args.request.bytesBase64)
  ensureMiodMigrationDirectory(stagingDirectory(args.storage, manifest))
  const acknowledgedOffset = appendMiodMigrationStagedChunk({
    channel: 'snapshot',
    path: stagedSnapshotPath(args.storage, manifest, descriptor),
    offset: args.request.offset,
    bytes,
    byteLength: descriptor.byteLength
  })
  return {
    migrationId: args.request.migrationId,
    manifestSha256: args.request.manifestSha256,
    ref: args.request.ref,
    acknowledgedOffset
  }
}

export function inspectMiodMigrationSnapshotUploads(
  manifest: MiodMigrationManifest,
  storage: TerminalScrollbackSnapshotStorage
): MiodMigrationSnapshotUploadState[] | undefined {
  const snapshots = manifest.payload.dormantState?.terminalScrollbackSnapshots ?? []
  if (snapshots.length === 0) {
    return undefined
  }
  return snapshots.map((descriptor) => ({
    ...descriptor,
    receivedBytes:
      inspectFinalSnapshot(storage, descriptor) === 'matching'
        ? descriptor.byteLength
        : miodMigrationStagedFileSize(
            stagedSnapshotPath(storage, manifest, descriptor),
            descriptor.byteLength
          )
  }))
}

export function assertMiodMigrationSnapshotsReady(
  manifest: MiodMigrationManifest,
  storage: TerminalScrollbackSnapshotStorage
): void {
  for (const upload of inspectMiodMigrationSnapshotUploads(manifest, storage) ?? []) {
    const finalStatus = inspectFinalSnapshot(storage, upload)
    if (finalStatus === 'conflict') {
      throw new Error(`miod_migration_snapshot_destination_conflict:${upload.ref}`)
    }
    if (upload.receivedBytes !== upload.byteLength) {
      throw new Error(`miod_migration_snapshot_incomplete:${upload.ref}`)
    }
    const path =
      finalStatus === 'matching'
        ? getTerminalScrollbackSnapshotPath(upload.ref, storage)
        : stagedSnapshotPath(storage, manifest, upload)
    if (!path || !miodMigrationFileMatches(path, upload)) {
      throw new Error(`miod_migration_snapshot_digest_mismatch:${upload.ref}`)
    }
  }
}

export function commitMiodMigrationSnapshots(
  manifest: MiodMigrationManifest,
  storage: TerminalScrollbackSnapshotStorage
): void {
  const snapshots = manifest.payload.dormantState?.terminalScrollbackSnapshots ?? []
  assertMiodMigrationSnapshotsReady(manifest, storage)
  const root = getTerminalScrollbackSnapshotRoot(storage)
  mkdirSync(root, { recursive: true, mode: 0o700 })
  for (const descriptor of snapshots) {
    const finalPath = getTerminalScrollbackSnapshotPath(descriptor.ref, storage)
    if (!finalPath) {
      throw new Error('miod_migration_snapshot_ref_invalid')
    }
    linkMiodMigrationStagedFile({
      stagedPath: stagedSnapshotPath(storage, manifest, descriptor),
      finalPath,
      expected: descriptor,
      conflictError: `miod_migration_snapshot_destination_conflict:${descriptor.ref}`
    })
  }
  syncDirectoryDurablySync(root)
  removeMiodMigrationStagingDirectory(root, manifest)
}

export function abortMiodMigrationSnapshots(
  manifest: MiodMigrationManifest,
  storage: TerminalScrollbackSnapshotStorage
): void {
  removeMiodMigrationStagingDirectory(getTerminalScrollbackSnapshotRoot(storage), manifest)
}

export function pruneMiodMigrationSnapshotStaging(
  stagedManifests: readonly MiodMigrationManifest[],
  storage: TerminalScrollbackSnapshotStorage
): void {
  pruneMiodMigrationStagingDirectories(getTerminalScrollbackSnapshotRoot(storage), stagedManifests)
}

function requireDescriptor(
  manifest: MiodMigrationManifest,
  ref: string
): MiodMigrationTerminalScrollbackSnapshot {
  const descriptor = manifest.payload.dormantState?.terminalScrollbackSnapshots?.find(
    (entry) => entry.ref === ref
  )
  if (!descriptor) {
    throw new Error('miod_migration_snapshot_unknown')
  }
  return descriptor
}

function inspectFinalSnapshot(
  storage: TerminalScrollbackSnapshotStorage,
  descriptor: MiodMigrationTerminalScrollbackSnapshot
): 'absent' | 'matching' | 'conflict' {
  return inspectMiodMigrationFinalFile(
    getTerminalScrollbackSnapshotPath(descriptor.ref, storage),
    descriptor
  )
}

function stagingDirectory(
  storage: TerminalScrollbackSnapshotStorage,
  manifest: MiodMigrationManifest
): string {
  return miodMigrationStagingDirectory(getTerminalScrollbackSnapshotRoot(storage), manifest)
}

function stagedSnapshotPath(
  storage: TerminalScrollbackSnapshotStorage,
  manifest: MiodMigrationManifest,
  descriptor: MiodMigrationTerminalScrollbackSnapshot
): string {
  return join(stagingDirectory(storage, manifest), `${descriptor.ref}.${descriptor.sha256}.part`)
}
