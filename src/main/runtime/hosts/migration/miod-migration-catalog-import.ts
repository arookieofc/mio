import type {
  MiodMigrationCatalogAbortResult,
  MiodMigrationCatalogReference,
  MiodMigrationCatalogReferenceAbortResult,
  MiodMigrationCatalogState,
  MiodMigrationManifest
} from '../../../../shared/miod-migration/miod-migration-manifest'
import type { MiodMigrationBlobDescriptor } from '../../../../shared/miod-migration/miod-migration-blob-transfer'
import type { Store } from '../../../persistence/loading-store/store'

/** A moved history waits while a shell runs in its worktree: that shell would overwrite it. */
type WorktreeHasLiveShells = (worktreeId: string) => boolean

type MiodMigrationCatalogFlushStore = Partial<Pick<Store, 'flushPendingOrThrowAsync'>>
type MiodMigrationCatalogStageStore = MiodMigrationCatalogFlushStore &
  Partial<Pick<Store, 'stageMiodMigrationCatalog'>>
type MiodMigrationCatalogCommitStore = MiodMigrationCatalogFlushStore &
  Partial<Pick<Store, 'commitStagedMiodMigrationCatalog' | 'installMiodMigrationReceivedBlobs'>>
type MiodMigrationCatalogAbortStore = MiodMigrationCatalogFlushStore &
  Partial<Pick<Store, 'abortStagedMiodMigrationCatalog'>>
type MiodMigrationCatalogAbortByReferenceStore = MiodMigrationCatalogFlushStore &
  Partial<Pick<Store, 'abortStagedMiodMigrationCatalogByReference'>>

export async function stageMiodMigrationCatalogDurably(args: {
  store: MiodMigrationCatalogStageStore
  manifest: MiodMigrationManifest
  signal?: AbortSignal
}): Promise<MiodMigrationCatalogState> {
  // SAFETY: Returned or mutable Store slots retain their original native missing-method failure.
  const result = args.store.stageMiodMigrationCatalog!(args.manifest)
  await flushMigrationState(args.store, args.signal)
  return result
}

export async function commitStagedMiodMigrationCatalogDurably(args: {
  store: MiodMigrationCatalogCommitStore
  manifest: MiodMigrationManifest
  signal?: AbortSignal
  expectedBlobs?: readonly MiodMigrationBlobDescriptor[]
  onDurableCommit: () => void
  worktreeHasLiveShells?: WorktreeHasLiveShells
}): Promise<MiodMigrationCatalogState> {
  // SAFETY: Returned or mutable Store slots retain their original native missing-method failure.
  const result = args.store.commitStagedMiodMigrationCatalog!(
    args.manifest,
    args.expectedBlobs ? { expectedBlobs: args.expectedBlobs } : {}
  )
  await flushMigrationState(args.store, args.signal)
  args.onDurableCommit()
  installReceivedBlobs(args.store, args.manifest, args.worktreeHasLiveShells)
  return result
}

/** After the durable commit, on its retries and state queries; the store load retries too. */
function installReceivedBlobs(
  store: Partial<Pick<Store, 'installMiodMigrationReceivedBlobs'>>,
  manifest: MiodMigrationManifest,
  worktreeHasLiveShells: WorktreeHasLiveShells | undefined
): void {
  try {
    store.installMiodMigrationReceivedBlobs?.(manifest, { worktreeHasLiveShells })
  } catch (error) {
    // The catalog is committed; a failed install keeps its blob for the next retry.
    console.error('[miod-migration] installing received blobs failed:', error)
  }
}

export async function abortStagedMiodMigrationCatalogDurably(args: {
  store: MiodMigrationCatalogAbortStore
  manifest: MiodMigrationManifest
  signal?: AbortSignal
}): Promise<MiodMigrationCatalogAbortResult> {
  // SAFETY: Returned or mutable Store slots retain their original native missing-method failure.
  const result = args.store.abortStagedMiodMigrationCatalog!(args.manifest)
  // An already-absent retry may follow an in-memory abort whose flush failed.
  if (result.state === 'absent') {
    await flushMigrationState(args.store, args.signal)
    return { ...result, durableAbsent: true }
  }
  return result
}

export async function abortStagedMiodMigrationCatalogByReferenceDurably(args: {
  store: MiodMigrationCatalogAbortByReferenceStore
  reference: MiodMigrationCatalogReference
  signal?: AbortSignal
}): Promise<MiodMigrationCatalogReferenceAbortResult> {
  // SAFETY: Returned or mutable Store slots retain their original native missing-method failure.
  const result = args.store.abortStagedMiodMigrationCatalogByReference!(args.reference)
  await flushMigrationState(args.store, args.signal)
  // Either answer is flushed first, so a source that cannot re-send the manifest may act on it.
  return result.state === 'absent'
    ? { ...result, durableAbsent: true }
    : { ...result, durableCommitted: true }
}

export function getMiodMigrationCatalogState(args: {
  store: Partial<Pick<Store, 'getMiodMigrationCatalogState' | 'installMiodMigrationReceivedBlobs'>>
  manifest: MiodMigrationManifest
  worktreeHasLiveShells?: WorktreeHasLiveShells
}): MiodMigrationCatalogState {
  // SAFETY: Returned or mutable Store slots retain their original native missing-method failure.
  const result = args.store.getMiodMigrationCatalogState!(args.manifest)
  if (result.state === 'committed') {
    installReceivedBlobs(args.store, args.manifest, args.worktreeHasLiveShells)
  }
  return result
}

function flushMigrationState(
  store: MiodMigrationCatalogFlushStore,
  signal?: AbortSignal
): Promise<void> {
  // SAFETY: Returned or mutable Store slots retain their original native missing-method failure.
  return store.flushPendingOrThrowAsync!({
    signal,
    drainToStableGeneration: false
  })
}
