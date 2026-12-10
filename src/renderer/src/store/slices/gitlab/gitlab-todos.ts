import type { StateCreator } from 'zustand'
import type { AppState } from '../../types'

export type GitLabTodosSlice = {
  gitlabTodosPendingCount: number
  gitlabTodosLastSyncedAt: number | null
  gitlabTodosPollingRevision: number
  setGitlabTodosPendingCount: (count: number) => void
  decrementGitlabTodosPendingCount: (delta?: number) => void
  bumpGitlabTodosRevision: () => void
}

export const createGitLabTodosSlice: StateCreator<AppState, [], [], GitLabTodosSlice> = (set) => ({
  gitlabTodosPendingCount: 0,
  gitlabTodosLastSyncedAt: null,
  gitlabTodosPollingRevision: 0,
  setGitlabTodosPendingCount: (count) =>
    set({
      gitlabTodosPendingCount: Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0,
      gitlabTodosLastSyncedAt: Date.now()
    }),
  decrementGitlabTodosPendingCount: (delta = 1) =>
    set((state) => ({
      gitlabTodosPendingCount: Math.max(
        0,
        state.gitlabTodosPendingCount -
          (Number.isFinite(delta) ? Math.max(0, Math.trunc(delta)) : 0)
      )
    })),
  bumpGitlabTodosRevision: () =>
    set((state) => ({
      gitlabTodosPollingRevision: state.gitlabTodosPollingRevision + 1
    }))
})
