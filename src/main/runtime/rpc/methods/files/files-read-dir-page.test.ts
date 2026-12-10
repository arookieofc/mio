import { expect, it } from 'vitest'
import { dirEntryCursor } from '../../../../../shared/file-listing/file-dir-page'
import { sortDirEntries } from '../../../../../shared/file-listing/file-name-sort'
import { DirListingPageCache } from './files-read-dir-page'

it('resumes the selected ordering after another order was requested and the cursor was deleted', async () => {
  const cache = new DirListingPageCache()
  const entries = sortDirEntries([
    { name: 'src', isDirectory: true, isSymlink: false },
    { name: 'a.ts', isDirectory: false, isSymlink: false },
    { name: 'b.md', isDirectory: false, isSymlink: false },
    { name: 'c.ts', isDirectory: false, isSymlink: false },
    { name: 'README', isDirectory: false, isSymlink: false }
  ])
  const request = { worktree: 'id:workspace', relativePath: '', limit: 3 } as const
  const list = async () => entries
  const typePage = await cache.readPage(
    'desktop',
    { ...request, order: 'folders-first-type' },
    list
  )
  expect(typePage.entries.map((entry) => entry.name)).toEqual(['src', 'README', 'b.md'])
  const namePage = await cache.readPage('desktop', { ...request, order: 'name' }, list)
  expect(namePage.entries.map((entry) => entry.name)).toEqual(['a.ts', 'b.md', 'c.ts'])
  const after = { name: 'b.md', isDirectory: false }
  expect(
    (
      await cache.readPage('desktop', { ...request, order: 'folders-first-type', after }, list)
    ).entries.map((entry) => entry.name)
  ).toEqual(['a.ts', 'c.ts'])

  cache.forgetWorkspace('workspace')
  const deleteCursor = async () => entries.filter((entry) => entry.name !== after.name)
  const remaining = await cache.readPage(
    'desktop',
    { ...request, order: 'folders-first-type', after },
    deleteCursor
  )
  expect(remaining.entries.map((entry) => entry.name)).toEqual(['a.ts', 'c.ts'])
  expect(remaining.hasMore).toBe(false)
})

it('resumes a newest-first directory page after its cursor entry disappears', async () => {
  const cache = new DirListingPageCache()
  const entries = sortDirEntries([
    { name: 'old.ts', isDirectory: false, isSymlink: false, modifiedAtMs: 1000 },
    { name: 'b.ts', isDirectory: false, isSymlink: false, modifiedAtMs: 2000 },
    { name: 'new.ts', isDirectory: false, isSymlink: false, modifiedAtMs: 3000 },
    { name: 'a.ts', isDirectory: false, isSymlink: false, modifiedAtMs: 2000 },
    { name: 'unknown.ts', isDirectory: false, isSymlink: false }
  ])
  const request = {
    worktree: 'id:workspace',
    relativePath: '',
    order: 'modified',
    limit: 2
  } as const
  const first = await cache.readPage('desktop', request, async () => entries)
  expect(first.entries.map((entry) => entry.name)).toEqual(['new.ts', 'a.ts'])
  const after = dirEntryCursor(first.entries[1])
  cache.forgetWorkspace('workspace')
  const next = await cache.readPage('desktop', { ...request, after, limit: 3 }, async () =>
    entries.filter((entry) => entry.name !== 'a.ts')
  )
  expect(next.entries.map((entry) => entry.name)).toEqual(['b.ts', 'old.ts', 'unknown.ts'])
  expect(next.hasMore).toBe(false)
})
