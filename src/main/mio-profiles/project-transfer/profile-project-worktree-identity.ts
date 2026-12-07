import { parseWorkspaceKey } from '../../../shared/workspace/identity/workspace-scope'
import '../../../shared/worktree/id'
import { WORKTREE_ID_SEPARATOR } from '../../../shared/terminal/pty/lifecycle/pty-session-id-format'
import {
  getWorktreeIdFromHostIdentity,
  isWorktreeHostIdentity
} from '../../../shared/worktree/host-qualified-identity'

export function isRepoWorktreeId(repoId: string, worktreeId: string): boolean {
  return worktreeId === repoId || worktreeId.startsWith(`${repoId}${WORKTREE_ID_SEPARATOR}`)
}

/** Consider both locator parses: worktree::/p can name repo worktree or an empty-repo workspace key.
 * Match ownerKeyBelongsToRepo, which accepts either interpretation. */
export function ownerKeyWorktreeIds(ownerKey: string): string[] {
  const rawOwnerKey = isWorktreeHostIdentity(ownerKey)
    ? getWorktreeIdFromHostIdentity(ownerKey)
    : ownerKey
  const scope = parseWorkspaceKey(ownerKey)
  return scope?.type === 'worktree' && scope.worktreeId !== rawOwnerKey
    ? [rawOwnerKey, scope.worktreeId]
    : [rawOwnerKey]
}

export function ownerKeyBelongsToRepo(ownerKey: string, repoId: string): boolean {
  const rawOwnerKey = isWorktreeHostIdentity(ownerKey)
    ? getWorktreeIdFromHostIdentity(ownerKey)
    : ownerKey
  if (isRepoWorktreeId(repoId, rawOwnerKey)) {
    return true
  }
  const parsed = parseWorkspaceKey(ownerKey)
  return parsed?.type === 'worktree' && isRepoWorktreeId(repoId, parsed.worktreeId)
}

export function removeRepoWorktreeRecord<T>(
  record: Record<string, T> | undefined,
  repoId: string
): Record<string, T> {
  const next = { ...record }
  for (const key of Object.keys(next)) {
    if (ownerKeyBelongsToRepo(key, repoId)) {
      delete next[key]
    }
  }
  return next
}
