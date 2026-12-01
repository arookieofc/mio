import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import type {
  ContinueRebaseResult,
  RebaseFromBaseResult
} from '../../../../../shared/git/status/git-status-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { toRuntimeWorktreeSelector } from '../../../runtime/rpc/targets/runtime-worktree-selector'
import { resolveRuntimeWorktreeByPath } from '../workspaces/web-runtime-worktree-catalog'

export function createGitRebaseActionsApi(): Pick<
  PreloadApi['git'],
  'continueRebase' | 'rebaseAutoStash' | 'rebaseFromBase'
> {
  return {
    continueRebase: async ({ worktreePath, action, expected }) => {
      const worktree = await resolveRuntimeWorktreeByPath(worktreePath)
      return callRuntimeResult<ContinueRebaseResult>('git.continueRebase', {
        worktree: toRuntimeWorktreeSelector(worktree.id),
        action,
        expected
      })
    },
    rebaseAutoStash: async ({ worktreePath }) => {
      const worktree = await resolveRuntimeWorktreeByPath(worktreePath)
      return callRuntimeResult<boolean>('git.rebaseAutoStash', {
        worktree: toRuntimeWorktreeSelector(worktree.id)
      })
    },
    rebaseFromBase: async ({ worktreePath, baseRef }) => {
      const worktree = await resolveRuntimeWorktreeByPath(worktreePath)
      return callRuntimeResult<RebaseFromBaseResult>('git.rebaseFromBase', {
        worktree: toRuntimeWorktreeSelector(worktree.id),
        baseRef
      })
    }
  }
}
