import type { GitLabTodo } from '../../../../shared/gitlab/gitlab-types'

export const GITLAB_TODOS_FOCUSED_POLL_MS = 120_000
export const GITLAB_TODOS_BACKGROUND_POLL_MS = 300_000
export const GITLAB_TODOS_MAX_BACKOFF_MS = 900_000
export const GITLAB_TODOS_SEEN_ID_LIMIT = 500

export type GitLabTodoPollTrackingState = {
  initialized: boolean
  seenIds: readonly number[]
}

export function createInitialGitLabTodoPollTrackingState(): GitLabTodoPollTrackingState {
  return {
    initialized: false,
    seenIds: []
  }
}

/**
 * Reconcile a fresh pending to-do list against previously observed IDs.
 * The first successful poll establishes a silent baseline so startup never bursts old to-dos.
 */
export function reconcilePolledGitLabTodos(
  state: GitLabTodoPollTrackingState,
  todos: readonly GitLabTodo[]
): { nextState: GitLabTodoPollTrackingState; newTodos: GitLabTodo[] } {
  const incomingIds: number[] = []
  const incomingSet = new Set<number>()
  for (const todo of todos) {
    if (typeof todo.id === 'number' && Number.isSafeInteger(todo.id) && todo.id > 0) {
      if (!incomingSet.has(todo.id)) {
        incomingSet.add(todo.id)
        incomingIds.push(todo.id)
      }
    }
  }

  if (!state.initialized) {
    return {
      nextState: {
        initialized: true,
        seenIds: incomingIds.slice(-GITLAB_TODOS_SEEN_ID_LIMIT)
      },
      newTodos: []
    }
  }

  const known = new Set(state.seenIds)
  const newTodos: GitLabTodo[] = []
  const additions: number[] = []
  const seenAddition = new Set<number>()
  for (const todo of todos) {
    if (typeof todo.id !== 'number' || !Number.isSafeInteger(todo.id) || todo.id <= 0) {
      continue
    }
    if (!known.has(todo.id)) {
      newTodos.push(todo)
      if (!seenAddition.has(todo.id)) {
        seenAddition.add(todo.id)
        additions.push(todo.id)
      }
    }
  }

  // Keep seen IDs monotonic across transient empty lists, bounded at GITLAB_TODOS_SEEN_ID_LIMIT.
  const merged = additions.length > 0 ? [...state.seenIds, ...additions] : [...state.seenIds]
  const trimmed =
    merged.length > GITLAB_TODOS_SEEN_ID_LIMIT
      ? merged.slice(merged.length - GITLAB_TODOS_SEEN_ID_LIMIT)
      : merged

  return {
    nextState: {
      initialized: true,
      seenIds: trimmed
    },
    newTodos
  }
}

/** Compute the next self-rescheduled poll delay based on window activity and failure streak. */
export function computeNextGitLabTodosPollDelayMs(args: {
  focused: boolean
  visible: boolean
  consecutiveFailures: number
}): number {
  if (args.consecutiveFailures > 0) {
    const exponent = Math.min(args.consecutiveFailures, 6)
    return Math.min(GITLAB_TODOS_FOCUSED_POLL_MS * 2 ** exponent, GITLAB_TODOS_MAX_BACKOFF_MS)
  }
  return args.focused && args.visible
    ? GITLAB_TODOS_FOCUSED_POLL_MS
    : GITLAB_TODOS_BACKGROUND_POLL_MS
}
