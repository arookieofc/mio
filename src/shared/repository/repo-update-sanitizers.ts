import type { GhAccountBinding } from '../github/accounts/account-binding'
import { normalizeGhAccountBinding } from '../github/accounts/account-binding'
import {
  normalizeCustomWorktreeVisibilitySources,
  normalizeWorktreeVisibilitySourcePreferences
} from '../worktree/visibility/visibility-sources'

type RepoVisibilityUpdates = {
  ghAccount?: GhAccountBinding | null
  customWorktreeVisibilitySources?: ReturnType<typeof normalizeCustomWorktreeVisibilitySources>
  worktreeVisibilitySourcePreferences?: ReturnType<
    typeof normalizeWorktreeVisibilitySourcePreferences
  >
}

export function sanitizeRepoVisibilityUpdates<T extends RepoVisibilityUpdates>(updates: T): T {
  const sanitized: T = { ...updates }
  if ('ghAccount' in sanitized && sanitized.ghAccount != null) {
    const ghAccount = normalizeGhAccountBinding(sanitized.ghAccount)
    if (!ghAccount) {
      delete sanitized.ghAccount
    } else {
      sanitized.ghAccount = ghAccount
    }
  }
  if ('customWorktreeVisibilitySources' in sanitized) {
    const sources = normalizeCustomWorktreeVisibilitySources(
      sanitized.customWorktreeVisibilitySources
    )
    if (!sources) {
      delete sanitized.customWorktreeVisibilitySources
    } else {
      sanitized.customWorktreeVisibilitySources = sources
    }
  }
  if ('worktreeVisibilitySourcePreferences' in sanitized) {
    const preferences = normalizeWorktreeVisibilitySourcePreferences(
      sanitized.worktreeVisibilitySourcePreferences
    )
    if (!preferences) {
      delete sanitized.worktreeVisibilitySourcePreferences
    } else {
      sanitized.worktreeVisibilitySourcePreferences = preferences
    }
  }
  return sanitized
}
