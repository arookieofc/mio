import { useSyncExternalStore } from 'react'

const worktrees = new Set<string>()
const listenersByWorktree = new Map<string, Set<() => void>>()

export function useHasSleepingMail(worktreeId: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      const listeners = listenersByWorktree.get(worktreeId) ?? new Set()
      listenersByWorktree.set(worktreeId, listeners.add(listener))
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0) {
          listenersByWorktree.delete(worktreeId)
        }
      }
    },
    () => worktrees.has(worktreeId),
    () => false
  )
}
