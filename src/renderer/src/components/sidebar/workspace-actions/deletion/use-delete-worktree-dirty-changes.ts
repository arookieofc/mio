import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useAppStore } from '@/store'
import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { GitStatusEntry } from '../../../../../../shared/git/status/git-status-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import type { WorktreeDeleteState } from '../../../../store/slices/worktrees/teardown/worktree-delete-state-types'
import {
  getDeleteWorktreeChangeCheckStates,
  getDeleteWorktreeDirtyChangeCounts,
  getDeleteWorktreeDirtyChangePreviews
} from './delete-worktree-dirty-change-counts'

const EMPTY_GIT_STATUS: Record<string, readonly GitStatusEntry[] | undefined> = {}
const EMPTY_GIT_ERRORS: Record<string, string | undefined> = {}

export function useDeleteWorktreeDirtyChanges({
  deleteTargets,
  gitStatusByWorktreeIdentity,
  deleteStateByWorktreeId,
  repoMap
}: {
  deleteTargets: readonly Worktree[]
  gitStatusByWorktreeIdentity: ReadonlyMap<string, readonly GitStatusEntry[] | null>
  deleteStateByWorktreeId: Record<string, WorktreeDeleteState | undefined>
  repoMap: ReadonlyMap<string, Repo>
}) {
  const gitStatusByWorktree = useAppStore(
    useShallow((s) => {
      if (deleteTargets.length === 0) {
        return EMPTY_GIT_STATUS
      }
      const picked: Record<string, readonly GitStatusEntry[] | undefined> = {}
      for (const target of deleteTargets) {
        if (!target.hostId) {
          picked[target.id] = s.gitStatusByWorktree[target.id]
        }
      }
      return picked
    })
  )
  const gitStatusReadErrorByWorktree = useAppStore(
    useShallow((s) => {
      if (deleteTargets.length === 0) {
        return EMPTY_GIT_ERRORS
      }
      const picked: Record<string, string | undefined> = {}
      for (const target of deleteTargets) {
        if (!target.hostId) {
          picked[target.id] = s.gitStatusReadErrorByWorktree[target.id]
        }
      }
      return picked
    })
  )
  return useMemo(() => {
    const statusInput = {
      deleteTargets,
      gitStatusByWorktree,
      gitStatusReadErrorByWorktree,
      gitStatusByWorktreeIdentity,
      repoMap
    }
    return {
      checkStates: getDeleteWorktreeChangeCheckStates(statusInput),
      counts: getDeleteWorktreeDirtyChangeCounts({ ...statusInput, deleteStateByWorktreeId }),
      previews: getDeleteWorktreeDirtyChangePreviews(statusInput)
    }
  }, [
    deleteStateByWorktreeId,
    deleteTargets,
    gitStatusByWorktree,
    gitStatusByWorktreeIdentity,
    gitStatusReadErrorByWorktree,
    repoMap
  ])
}
