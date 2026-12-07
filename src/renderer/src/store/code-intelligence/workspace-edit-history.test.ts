import { expect, it } from 'vitest'
import {
  discardWorkspaceEditHistory,
  recordWorkspaceEditHistory,
  restoreWorkspaceEditHistory,
  workspaceEditHistoryAvailable,
  workspaceEditHistoryScope
} from './workspace-edit-history'

it('restores in workspace order and drops that workspace’s redo after a new edit', async () => {
  const local = workspaceEditHistoryScope('same-id', '/project', null, undefined)
  const remote = workspaceEditHistoryScope('same-id', '/project', 'runner', 2)
  const states = new Map<string, string>()
  const register = (scope: string, ticket: string) =>
    recordWorkspaceEditHistory(
      {
        scope,
        paths: new Set(['/project/example.ts']),
        ticket,
        restore: async (direction) => {
          states.set(ticket, direction)
        },
        release: () => {
          states.set(ticket, 'released')
        }
      },
      60_000
    )

  try {
    register(local, 'first')
    register(local, 'second')
    register(remote, 'other-host')
    await expect(restoreWorkspaceEditHistory(local, 'undo', 'first')).rejects.toThrow()
    await restoreWorkspaceEditHistory(local, 'undo')
    await restoreWorkspaceEditHistory(local, 'undo')
    expect([...states]).toEqual([
      ['second', 'undo'],
      ['first', 'undo']
    ])
    await restoreWorkspaceEditHistory(remote, 'undo')
    await restoreWorkspaceEditHistory(local, 'redo')
    expect(states.get('first')).toBe('redo')
    register(local, 'replacement')
    expect(states.get('second')).toBe('released')
    expect(workspaceEditHistoryAvailable(local, 'redo')).toBe(false)
    expect(workspaceEditHistoryAvailable(remote, 'redo')).toBe(true)
  } finally {
    for (const ticket of ['first', 'second', 'other-host', 'replacement']) {
      discardWorkspaceEditHistory(ticket)
    }
  }
})
