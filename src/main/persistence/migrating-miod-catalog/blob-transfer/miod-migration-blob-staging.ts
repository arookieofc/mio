// The manifest omits blobs; descriptor filenames make staged uploads resumable after restart.
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  MIOD_MIGRATION_BLOB_KINDS,
  assertMiodMigrationBlobSet,
  decodeMiodMigrationBlobChunk,
  miodMigrationBlobIdentity,
  parseMiodMigrationBlobDescriptor,
  sameMiodMigrationBlob,
  type MiodMigrationBlobChunkRequest,
  type MiodMigrationBlobChunkResult,
  type MiodMigrationBlobDescriptor,
  type MiodMigrationBlobKind,
  type MiodMigrationBlobUploadState
} from '../../../../shared/miod-migration/miod-migration-blob-transfer'
import type { MiodMigrationManifest } from '../../../../shared/miod-migration/miod-migration-manifest'
import { syncDirectoryDurablySync } from '../../../filesystem/durable-file-write'
import {
  appendMiodMigrationStagedChunk,
  ensureMiodMigrationDirectory,
  inspectMiodMigrationFinalFile,
  linkMiodMigrationStagedFile,
  miodMigrationFileMatches,
  miodMigrationStagedFileSize,
  miodMigrationStagingDirectory,
  miodMigrationStagingKey,
  pruneMiodMigrationKeyedDirectories,
  pruneMiodMigrationStagingDirectories,
  removeMiodMigrationStagingDirectory,
  requireStagedMiodMigrationManifest,
  type MiodMigrationRequestIdentity
} from './miod-migration-staged-file'

const RECEIVED_DIRECTORY = 'received'
const STAGED_BLOB_NAME = /^([^.]+)\.([a-f0-9]{64})\.([1-9][0-9]*)\.part$/

type MiodMigrationBlobName = Pick<MiodMigrationBlobDescriptor, 'blobKind' | 'key'>

type ReceivedBlobPathResolver = (
  root: string,
  manifest: MiodMigrationRequestIdentity,
  descriptor: MiodMigrationBlobName
) => string

const receivedDirectoryPath: ReceivedBlobPathResolver = (root, manifest, descriptor) =>
  join(receivedBlobsDirectory(root, manifest), descriptor.blobKind, descriptor.key)

const RECEIVED_BLOB_DESTINATIONS: Record<MiodMigrationBlobKind, ReceivedBlobPathResolver> = {
  'terminal-restore-hints': receivedDirectoryPath,
  'shell-history': receivedDirectoryPath,
  'agent-session-records': receivedDirectoryPath,
  'terminal-history': receivedDirectoryPath,
  'automation-run-history': receivedDirectoryPath
}

export function getMiodMigrationReceivedBlobPath(
  root: string,
  manifest: MiodMigrationRequestIdentity,
  descriptor: MiodMigrationBlobName
): string {
  return RECEIVED_BLOB_DESTINATIONS[descriptor.blobKind](root, manifest, descriptor)
}

export function listMiodMigrationReceivedBlobNames(
  root: string,
  manifest: MiodMigrationRequestIdentity,
  blobKind: MiodMigrationBlobKind
): string[] {
  return readDirectory(join(receivedBlobsDirectory(root, manifest), blobKind))
}

export type MiodMigrationBlobChunkStaging = {
  stagedManifest: MiodMigrationManifest | null
  root: string
  request: MiodMigrationBlobChunkRequest
}

export function stageMiodMigrationBlobChunk(
  args: MiodMigrationBlobChunkStaging
): MiodMigrationBlobChunkResult {
  const manifest = requireStagedMiodMigrationManifest(
    args.stagedManifest,
    args.request,
    'miod_migration_blob_catalog_not_staged'
  )
  const descriptor = parseMiodMigrationBlobDescriptor(args.request.blob)
  const bytes = decodeMiodMigrationBlobChunk(args.request.bytesBase64)
  const staged = stagedBlobDescriptors(args.root, manifest)
  const existing = staged.find(
    (entry) => miodMigrationBlobIdentity(entry) === miodMigrationBlobIdentity(descriptor)
  )
  if (existing && !sameMiodMigrationBlob(existing, descriptor)) {
    // Replacing staged bytes requires abort and restage.
    throw new Error(`miod_migration_blob_descriptor_conflict:${descriptor.blobKind}`)
  }
  if (!existing) {
    assertMiodMigrationBlobSet([...staged, descriptor])
  }
  const path = stagedBlobPath(args.root, manifest, descriptor)
  ensureMiodMigrationDirectory(dirname(path))
  const receivedBytes = appendMiodMigrationStagedChunk({
    channel: 'blob',
    path,
    offset: args.request.offset,
    bytes,
    byteLength: descriptor.byteLength
  })
  return {
    migrationId: args.request.migrationId,
    manifestSha256: args.request.manifestSha256,
    blobKind: descriptor.blobKind,
    key: descriptor.key,
    receivedBytes
  }
}

export function inspectMiodMigrationBlobUploads(
  manifest: MiodMigrationManifest,
  root: string
): MiodMigrationBlobUploadState[] | undefined {
  const uploads = stagedBlobDescriptors(root, manifest).map((descriptor) => ({
    ...descriptor,
    receivedBytes:
      inspectReceivedBlob(root, manifest, descriptor) === 'matching'
        ? descriptor.byteLength
        : miodMigrationStagedFileSize(
            stagedBlobPath(root, manifest, descriptor),
            descriptor.byteLength
          )
  }))
  return uploads.length > 0 ? uploads : undefined
}

export function assertMiodMigrationBlobsReady(manifest: MiodMigrationManifest, root: string): void {
  for (const upload of inspectMiodMigrationBlobUploads(manifest, root) ?? []) {
    const label = `${upload.blobKind}:${upload.key}`
    const finalStatus = inspectReceivedBlob(root, manifest, upload)
    if (finalStatus === 'conflict') {
      throw new Error(`miod_migration_blob_destination_conflict:${label}`)
    }
    if (upload.receivedBytes !== upload.byteLength) {
      throw new Error(`miod_migration_blob_incomplete:${label}`)
    }
    if (
      finalStatus !== 'matching' &&
      !miodMigrationFileMatches(stagedBlobPath(root, manifest, upload), upload)
    ) {
      throw new Error(`miod_migration_blob_digest_mismatch:${label}`)
    }
  }
}

/** Verified staged files; call after assertMiodMigrationBlobsReady in the same synchronous turn. */
export function stagedMiodMigrationBlobFiles(
  manifest: MiodMigrationManifest,
  root: string
): { descriptor: MiodMigrationBlobDescriptor; path: string }[] {
  return stagedBlobDescriptors(root, manifest).map((descriptor) => ({
    descriptor,
    path: stagedBlobPath(root, manifest, descriptor)
  }))
}

/** A blob's verified bytes, staged or already moved to received by an earlier commit attempt. */
export function readMiodMigrationBlob(
  manifest: MiodMigrationManifest,
  root: string,
  descriptor: MiodMigrationBlobDescriptor
): Buffer {
  for (const path of [
    stagedBlobPath(root, manifest, descriptor),
    getMiodMigrationReceivedBlobPath(root, manifest, descriptor)
  ]) {
    if (miodMigrationFileMatches(path, descriptor)) {
      return readFileSync(path)
    }
  }
  throw new Error(`miod_migration_blob_incomplete:${descriptor.blobKind}:${descriptor.key}`)
}

/** Reject missing or extra blobs, including leftovers from another capture. */
export function assertMiodMigrationBlobSetMatches(
  manifest: MiodMigrationManifest,
  root: string,
  expected: readonly MiodMigrationBlobDescriptor[]
): void {
  assertMiodMigrationBlobSet(expected)
  const wanted = new Map(expected.map((entry) => [miodMigrationBlobIdentity(entry), entry]))
  const staged = stagedBlobDescriptors(root, manifest)
  const stagedIds = new Set(staged.map(miodMigrationBlobIdentity))
  for (const descriptor of staged) {
    const match = wanted.get(miodMigrationBlobIdentity(descriptor))
    if (!match || !sameMiodMigrationBlob(match, descriptor)) {
      throw blobSetMismatch(descriptor)
    }
  }
  for (const identity of receivedBlobIdentities(root, manifest)) {
    if (!wanted.has(identity)) {
      throw new Error('miod_migration_blob_set_mismatch')
    }
  }
  for (const descriptor of expected) {
    // Previous commit attempts may have moved these bytes to received.
    if (
      !stagedIds.has(miodMigrationBlobIdentity(descriptor)) &&
      inspectReceivedBlob(root, manifest, descriptor) !== 'matching'
    ) {
      throw blobSetMismatch(descriptor)
    }
  }
}

/** Call assertMiodMigrationBlobsReady in the same synchronous turn so no chunk can change verified bytes. */
export function commitMiodMigrationBlobs(manifest: MiodMigrationManifest, root: string): void {
  const directories = new Set<string>()
  for (const descriptor of stagedBlobDescriptors(root, manifest)) {
    const finalPath = getMiodMigrationReceivedBlobPath(root, manifest, descriptor)
    ensureMiodMigrationDirectory(dirname(finalPath))
    linkMiodMigrationStagedFile({
      stagedPath: stagedBlobPath(root, manifest, descriptor),
      finalPath,
      expected: descriptor,
      conflictError: `miod_migration_blob_destination_conflict:${descriptor.blobKind}:${descriptor.key}`
    })
    directories.add(dirname(finalPath))
  }
  for (const directory of directories) {
    syncDirectoryDurablySync(directory)
  }
  removeMiodMigrationStagingDirectory(root, manifest)
}

/** Also remove blobs moved by a commit that never landed. */
export function abortMiodMigrationBlobs(manifest: MiodMigrationManifest, root: string): void {
  removeMiodMigrationStagingDirectory(root, manifest)
  rmSync(receivedBlobsDirectory(root, manifest), { recursive: true, force: true })
}

export function pruneMiodMigrationBlobStaging(
  stagedManifests: readonly MiodMigrationManifest[],
  committedMigrations: readonly MiodMigrationRequestIdentity[],
  root: string
): void {
  pruneMiodMigrationStagingDirectories(root, stagedManifests)
  pruneMiodMigrationKeyedDirectories(join(root, RECEIVED_DIRECTORY), [
    ...stagedManifests,
    ...committedMigrations
  ])
}

function blobSetMismatch(descriptor: MiodMigrationBlobDescriptor): Error {
  return new Error(`miod_migration_blob_set_mismatch:${descriptor.blobKind}:${descriptor.key}`)
}

function receivedBlobIdentities(root: string, manifest: MiodMigrationManifest): string[] {
  const received = receivedBlobsDirectory(root, manifest)
  return MIOD_MIGRATION_BLOB_KINDS.flatMap((blobKind) =>
    readDirectory(join(received, blobKind)).map((key) =>
      miodMigrationBlobIdentity({ blobKind, key })
    )
  )
}

function stagedBlobDescriptors(
  root: string,
  manifest: MiodMigrationManifest
): MiodMigrationBlobDescriptor[] {
  const staging = miodMigrationStagingDirectory(root, manifest)
  const descriptors: MiodMigrationBlobDescriptor[] = []
  for (const blobKind of MIOD_MIGRATION_BLOB_KINDS) {
    for (const name of readDirectory(join(staging, blobKind))) {
      const match = STAGED_BLOB_NAME.exec(name)
      if (!match) {
        continue
      }
      try {
        descriptors.push(
          parseMiodMigrationBlobDescriptor({
            blobKind,
            key: match[1],
            sha256: match[2],
            byteLength: Number(match[3])
          })
        )
      } catch {
        // Foreign names cannot belong to the staged set.
      }
    }
  }
  return descriptors
}

function readDirectory(path: string): string[] {
  try {
    return readdirSync(path).sort()
  } catch {
    return []
  }
}

function inspectReceivedBlob(
  root: string,
  manifest: MiodMigrationManifest,
  descriptor: MiodMigrationBlobDescriptor
): 'absent' | 'matching' | 'conflict' {
  return inspectMiodMigrationFinalFile(
    getMiodMigrationReceivedBlobPath(root, manifest, descriptor),
    descriptor
  )
}

function receivedBlobsDirectory(root: string, manifest: MiodMigrationRequestIdentity): string {
  return join(root, RECEIVED_DIRECTORY, miodMigrationStagingKey(manifest))
}

function stagedBlobPath(
  root: string,
  manifest: MiodMigrationManifest,
  descriptor: MiodMigrationBlobDescriptor
): string {
  return join(
    miodMigrationStagingDirectory(root, manifest),
    descriptor.blobKind,
    `${descriptor.key}.${descriptor.sha256}.${descriptor.byteLength}.part`
  )
}
