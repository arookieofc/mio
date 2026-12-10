import type { z } from 'zod'
import type { WorktreeRemove } from '../../shared/rpc-contract/workspaces/worktree-params'
import type { RecipeHostRemovalState } from '../../shared/remote-runtime/ephemeral-vm-recipes/recipe-host-removal'

export type RecipeWorkspaceRemoveParams = z.infer<typeof WorktreeRemove>

export type RecipeWorkspaceRemoval = Record<string, unknown> & {
  removed: true
  host: { runtimeId: string; state: RecipeHostRemovalState }
}
