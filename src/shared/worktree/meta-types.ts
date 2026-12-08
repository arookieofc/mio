import type { WorktreeMetadataFields } from './types'
import type { MioWorkspaceLayout } from './paths/mio-workspace-layout'
import type { ExternalConversationLink } from '../connectors/external-conversation-link'

export type ArchivedCheckout = {
  branch: string
  archivedAt: number
  /** isArchived before the archive, so a refused archive puts it back. */
  wasArchived?: boolean
}

export type WorktreeMeta = WorktreeMetadataFields & {
  /** True when a user-authored label must survive branch changes. */
  displayNameIsPinned?: boolean
  /** Set while archived with the checkout removed from disk; restore recreates it from this branch. */
  archivedCheckout?: ArchivedCheckout
  /** True when Mio checked out a pre-existing local branch that delete must not prune. */
  preserveBranchOnDelete?: boolean
  /** The user switched to or created the current branch in Mio, so first-work naming must not rename it. */
  branchNameIsUserChosen?: boolean
  /** Explicit marker stamped when Mio creates the worktree. */
  mioCreatedAt?: number
  mioCreationSource?: 'desktop' | 'runtime' | 'cli' | 'ssh'
  /** Workspace layout active when Mio created the worktree. */
  mioCreationWorkspaceLayout?: MioWorkspaceLayout
  /** System-owned connector threads whose agents run here; never published on `Worktree`. */
  externalConversations?: ExternalConversationLink[]
}
