import { createVoidListeners } from '../../../../../../shared/events/void-listeners'
import type { WorktreeCreateBaseFallback } from '../../../../../../shared/worktree/create-types'

const notices: WorktreeCreateBaseFallback[] = []
const { listeners, notify: notifyListeners } = createVoidListeners()

export function requestWorktreeBaseFallbackNotice(notice: WorktreeCreateBaseFallback): void {
  notices.push(notice)
  notifyListeners()
}

export function dismissWorktreeBaseFallbackNotice(): void {
  if (notices.shift()) {
    notifyListeners()
  }
}

export function getWorktreeBaseFallbackNotice(): WorktreeCreateBaseFallback | null {
  return notices[0] ?? null
}

export function subscribeWorktreeBaseFallbackNotice(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
