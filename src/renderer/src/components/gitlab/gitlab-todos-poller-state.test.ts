import { describe, expect, it } from 'vitest'
import type { GitLabTodo } from '../../../../shared/gitlab/gitlab-types'
import {
  computeNextGitLabTodosPollDelayMs,
  createInitialGitLabTodoPollTrackingState,
  reconcilePolledGitLabTodos
} from './gitlab-todos-poller-state'

function todo(id: number): GitLabTodo {
  return {
    id,
    actionName: 'mentioned',
    targetType: 'MergeRequest',
    targetIid: id,
    targetTitle: `MR !${id}`,
    targetUrl: `https://gitlab.example.com/group/repo/-/merge_requests/${id}`,
    projectPath: 'group/repo',
    authorUsername: 'alice',
    authorAvatarUrl: '',
    updatedAt: '2026-12-09T06:00:00Z',
    state: 'pending'
  }
}

describe('gitlab-todos-poller-state', () => {
  it('establishes a silent baseline on first poll and surfaces only unseen items afterward', () => {
    const initial = createInitialGitLabTodoPollTrackingState()
    const first = reconcilePolledGitLabTodos(initial, [todo(10), todo(11)])
    expect(first.newTodos).toEqual([])
    expect(first.nextState).toEqual({
      initialized: true,
      seenIds: [10, 11]
    })

    // A transient empty list does not erase previously seen IDs.
    const emptyPoll = reconcilePolledGitLabTodos(first.nextState, [])
    expect(emptyPoll.newTodos).toEqual([])
    expect(emptyPoll.nextState.seenIds).toEqual([10, 11])

    // Existing ID 10 stays silent even after an empty poll; only new ID 12 alerts.
    const third = reconcilePolledGitLabTodos(emptyPoll.nextState, [todo(12), todo(10)])
    expect(third.newTodos.map((item) => item.id)).toEqual([12])
    expect(third.nextState.seenIds).toEqual([10, 11, 12])
  })

  it('computes focused, background, and capped exponential failure backoff delays', () => {
    expect(
      computeNextGitLabTodosPollDelayMs({ focused: true, visible: true, consecutiveFailures: 0 })
    ).toBe(120_000)
    expect(
      computeNextGitLabTodosPollDelayMs({ focused: false, visible: true, consecutiveFailures: 0 })
    ).toBe(300_000)
    expect(
      computeNextGitLabTodosPollDelayMs({ focused: true, visible: false, consecutiveFailures: 0 })
    ).toBe(300_000)
    expect(
      computeNextGitLabTodosPollDelayMs({ focused: true, visible: true, consecutiveFailures: 1 })
    ).toBe(240_000)
    expect(
      computeNextGitLabTodosPollDelayMs({ focused: true, visible: true, consecutiveFailures: 2 })
    ).toBe(480_000)
    expect(
      computeNextGitLabTodosPollDelayMs({ focused: true, visible: true, consecutiveFailures: 5 })
    ).toBe(900_000)
  })
})
