import { getRepoExecutionHostId } from '../../../shared/execution-host/execution-host'
import type { Repo } from '../../../shared/repository/repo-types'
import { hostWorktreeTarget } from '../../../shared/worktree/host-qualified-identity'
import { getRepoIdFromWorktreeId } from '../../../shared/worktree/id'
import type { WorktreeMeta } from '../../../shared/worktree/meta-types'
import type { RuntimeStore } from '../../runtime/construction/runtime-store-contract'

function sanitizeWorktreeMetaFields(meta: Record<string, unknown>): Partial<WorktreeMeta> | null {
  const safe: Partial<WorktreeMeta> = {}
  if (typeof meta.displayName === 'string' && meta.displayName.length > 0) {
    safe.displayName = meta.displayName
  }
  if (typeof meta.displayNameIsPinned === 'boolean') {
    safe.displayNameIsPinned = meta.displayNameIsPinned
  }
  if (typeof meta.comment === 'string' && meta.comment.length > 0) {
    safe.comment = meta.comment
  }
  if (typeof meta.linkedIssue === 'number' || meta.linkedIssue === null) {
    safe.linkedIssue = meta.linkedIssue
  }
  if (typeof meta.linkedPR === 'number' || meta.linkedPR === null) {
    safe.linkedPR = meta.linkedPR
  }
  if (typeof meta.linkedLinearIssue === 'string' || meta.linkedLinearIssue === null) {
    safe.linkedLinearIssue = meta.linkedLinearIssue
  }
  if (typeof meta.isPinned === 'boolean') {
    safe.isPinned = meta.isPinned
  }
  if (typeof meta.isArchived === 'boolean') {
    safe.isArchived = meta.isArchived
  }
  if (typeof meta.sortOrder === 'number' && Number.isFinite(meta.sortOrder)) {
    safe.sortOrder = meta.sortOrder
  }
  if (typeof meta.manualOrder === 'number' && Number.isFinite(meta.manualOrder)) {
    safe.manualOrder = meta.manualOrder
  }
  if (typeof meta.workspaceStatus === 'string' && meta.workspaceStatus.length > 0) {
    safe.workspaceStatus = meta.workspaceStatus
  }
  const hasMeaningfulField =
    Boolean(safe.displayName) ||
    Boolean(safe.comment) ||
    safe.linkedIssue != null ||
    safe.linkedPR != null ||
    Boolean(safe.linkedLinearIssue) ||
    safe.isPinned === true ||
    safe.isArchived === true ||
    Boolean(safe.workspaceStatus)
  return hasMeaningfulField ? safe : null
}

function hasExistingUserWorktreeMeta(existing: WorktreeMeta | undefined): boolean {
  if (!existing) {
    return false
  }
  return Boolean(
    existing.displayName ||
    existing.comment ||
    existing.linkedIssue !== null ||
    existing.linkedPR !== null ||
    existing.linkedLinearIssue !== null ||
    existing.isPinned ||
    existing.isArchived
  )
}

export function importOrcaWorktreeMetadata(
  store: RuntimeStore,
  sourceWorktreeMeta: Readonly<Record<string, Record<string, unknown>>>,
  mioItemsById: ReadonlyMap<string, readonly Repo[]>
): number {
  let worktreeMetaImported = 0
  for (const [worktreeId, meta] of Object.entries(sourceWorktreeMeta)) {
    const ownerItemId = getRepoIdFromWorktreeId(worktreeId)
    const ownerCandidates = mioItemsById.get(ownerItemId)
    if (!ownerCandidates || ownerCandidates.length === 0) {
      continue
    }
    const matchedOwner =
      (typeof meta.hostId === 'string'
        ? ownerCandidates.find((entry) => getRepoExecutionHostId(entry) === meta.hostId)
        : undefined) ?? ownerCandidates[0]
    const hostId = getRepoExecutionHostId(matchedOwner)
    const existing =
      store.getWorktreeMetaForHost?.(worktreeId, hostId) ?? store.getWorktreeMeta?.(worktreeId)
    if (hasExistingUserWorktreeMeta(existing)) {
      continue
    }
    const safeMeta = sanitizeWorktreeMetaFields(meta)
    if (!safeMeta) {
      continue
    }
    store.setWorktreeMeta(hostWorktreeTarget({ id: worktreeId, hostId }), safeMeta)
    worktreeMetaImported += 1
  }
  return worktreeMetaImported
}
