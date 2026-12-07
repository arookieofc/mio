import { afterEach, expect, test } from 'vitest'
import { replaceRuntimeEnvironmentRevisions } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { captureRecentLocationOwner, RecentCodeLocations } from './recent-code-locations'

afterEach(() => replaceRuntimeEnvironmentRevisions([]))

test('preserves the last actual edit and never reuses a retired host’s locations', () => {
  const paired = [{ id: 'remote', createdAt: 1, pairingRevision: 1 }]
  replaceRuntimeEnvironmentRevisions(paired)
  const workspace = { root: '/project', worktreeId: 'project' }
  const remote = { ...workspace, target: { kind: 'environment', environmentId: 'remote' } } as const
  const original = captureRecentLocationOwner(remote)!
  const local = captureRecentLocationOwner({ ...workspace, target: { kind: 'local' } })!
  const history = new RecentCodeLocations()
  history.record(
    original,
    '/project/source.ts',
    { line: 7, column: 3, preview: 'remote edit' },
    true
  )
  history.record(
    original,
    '/project/source.ts',
    { line: 9, column: 1, preview: 'remote visit' },
    false
  )
  history.record(local, '/project/source.ts', { line: 8, column: 2, preview: 'local edit' }, true)
  expect(history.list(original, true).map(({ preview, line }) => [preview, line])).toEqual([
    ['remote edit', 7]
  ])
  expect(history.list(original).map(({ preview }) => preview)).toEqual(['remote visit'])

  replaceRuntimeEnvironmentRevisions(paired, { retired: ['remote'], sameHost: [] })
  history.record(
    original,
    '/project/source.ts',
    { line: 12, column: 1, preview: 'stale buffer' },
    true
  )
  expect(history.list(original)).toEqual([])
  expect(history.list(captureRecentLocationOwner(remote)!, true)).toEqual([])
  expect(history.list(local, true).map(({ preview }) => preview)).toEqual(['local edit'])
})
