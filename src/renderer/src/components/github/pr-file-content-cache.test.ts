import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GitHubPRFileContents } from '../../../../shared/github/pull-requests/pull-request-types'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'
import { PR_FILE_CONTENT_CACHE_MAX_BYTES } from './pr-file-content-size'
import type * as DialogCache from '../github-item-dialog/load-item-details/pr-file-content-cache'
import type * as PageCache from '../pull-request-page/cache/file-content'

const mocks = vi.hoisted(() => ({ local: vi.fn(), rpc: vi.fn() }))
vi.mock('@/runtime/rpc/calls/runtime-rpc-call', () => ({ callRuntimeRpc: mocks.rpc }))

let dialog: typeof DialogCache
let page: typeof PageCache
type RequestArgs = Parameters<typeof dialog.loadPRFileContents>[0]
const contents: GitHubPRFileContents = {
  original: 'before',
  modified: 'after',
  originalIsBinary: false,
  modifiedIsBinary: false
}
const sourceContext: TaskSourceContext = {
  kind: 'task-source',
  provider: 'github',
  projectId: 'project',
  hostId: 'runtime:remote',
  repoId: 'remote-repo',
  accountLabel: 'account'
}
function args(path = 'file.ts'): RequestArgs {
  return {
    repoPath: '/repo',
    repoId: 'repo',
    prNumber: 7,
    file: { path, status: 'modified', additions: 1, deletions: 1, isBinary: false },
    headSha: 'head',
    baseSha: 'base'
  }
}

beforeEach(async () => {
  vi.resetModules()
  mocks.local.mockReset().mockResolvedValue(contents)
  mocks.rpc.mockReset().mockResolvedValue(contents)
  vi.stubGlobal('window', { api: { gh: { prFileContents: mocks.local } } })
  dialog = await import('../github-item-dialog/load-item-details/pr-file-content-cache')
  page = await import('../pull-request-page/cache/file-content')
})
afterEach(() => vi.unstubAllGlobals())

describe.each([
  { name: 'dialog', cache: () => dialog },
  { name: 'page', cache: () => page }
])('$name PR file cache', ({ cache }) => {
  it('shares pending requests and retains resolved contents with the local IPC payload', async () => {
    const pending = Promise.withResolvers<GitHubPRFileContents>()
    mocks.local.mockReturnValueOnce(pending.promise)
    const request = cache().loadPRFileContents(args())
    expect(cache().loadPRFileContents(args())).toBe(request)
    pending.resolve(contents)
    await expect(request).resolves.toBe(contents)
    await expect(cache().loadPRFileContents(args())).resolves.toBe(contents)
    expect(mocks.local).toHaveBeenCalledExactlyOnceWith({
      repoPath: '/repo',
      repoId: 'repo',
      sourceContext: undefined,
      prNumber: 7,
      prRepo: null,
      path: 'file.ts',
      oldPath: undefined,
      status: 'modified',
      headSha: 'head',
      baseSha: 'base'
    })
    expect(mocks.rpc).not.toHaveBeenCalled()
  })

  it.each(['remote-repo', undefined])('routes runtime requests with repo %s', async (repoId) => {
    const requestArgs = { ...args(), sourceContext: { ...sourceContext, repoId } }
    await cache().loadPRFileContents(requestArgs)
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith(
      { kind: 'environment', environmentId: 'remote' },
      'github.prFileContents',
      {
        repo: repoId ?? 'repo',
        prNumber: 7,
        prRepo: null,
        path: 'file.ts',
        oldPath: undefined,
        status: 'modified',
        headSha: 'head',
        baseSha: 'base'
      },
      { timeoutMs: 30_000 }
    )
    expect(mocks.local).not.toHaveBeenCalled()
  })

  it('separates repository, revision, file, host, account and source identities', () => {
    const original = { ...args(), sourceContext, prRepo: { owner: 'owner', repo: 'name' } }
    const variants: RequestArgs[] = [
      { ...original, repoId: 'other' },
      { ...original, prNumber: 8 },
      { ...original, headSha: 'other' },
      { ...original, baseSha: 'other' },
      { ...original, prRepo: { owner: 'other', repo: 'name' } },
      { ...original, prRepo: { owner: 'owner', repo: 'other' } },
      { ...original, prRepo: { ...original.prRepo, host: 'enterprise.example' } },
      ...[{ path: 'other.ts' }, { oldPath: 'before.ts' }, { status: 'added' as const }].map(
        (file) => ({ ...original, file: { ...original.file, ...file } })
      ),
      ...[
        { hostId: 'runtime:other' as const },
        { accountLabel: 'other' },
        { repoId: 'other' },
        { projectId: 'other' },
        { projectHostSetupId: 'setup' },
        { providerIdentity: { provider: 'github' as const, owner: 'owner', repo: 'name' } }
      ].map((source) => ({ ...original, sourceContext: { ...sourceContext, ...source } })),
      { ...original, sourceContext: null }
    ]
    const keys = [original, ...variants].map(cache().getPRFileContentCacheKey)
    expect(new Set(keys).size).toBe(keys.length)
    expect(cache().getPRFileContentCacheKey({ ...original, repoPath: '/moved' })).toBe(keys[0])
    expect(
      cache().getPRFileContentCacheKey({
        ...original,
        prRepo: { owner: 'OWNER', repo: 'NAME', host: 'github.com' }
      })
    ).toBe(keys[0])
    expect(cache().getPRFileContentCacheKey({ ...args(), repoId: '' })).not.toBe(
      cache().getPRFileContentCacheKey({ ...args(), repoId: '', repoPath: '/other' })
    )
  })

  it('propagates failures and retries instead of caching rejections', async () => {
    const failure = new Error('offline')
    mocks.local.mockRejectedValueOnce(failure)
    await expect(cache().loadPRFileContents(args())).rejects.toBe(failure)
    await expect(cache().loadPRFileContents(args())).resolves.toBe(contents)
    expect(mocks.local).toHaveBeenCalledTimes(2)
  })

  it('evicts the least recently used entry at 64 entries', async () => {
    for (let index = 0; index < 64; index++) {
      await cache().loadPRFileContents(args(`${index}`))
    }
    await cache().loadPRFileContents(args('0'))
    await cache().loadPRFileContents(args('64'))
    await cache().loadPRFileContents(args('0'))
    expect(mocks.local).toHaveBeenCalledTimes(65)
    await cache().loadPRFileContents(args('1'))
    expect(mocks.local).toHaveBeenCalledTimes(66)
  })

  it.each(['resolve', 'reject'] as const)(
    'ignores a stale %s after pending eviction',
    async (outcome) => {
      const pending = Promise.withResolvers<GitHubPRFileContents>()
      mocks.local.mockReturnValueOnce(pending.promise)
      const first = cache().loadPRFileContents(args())
      const observed = first.catch((error: unknown) => error)
      for (let index = 0; index < 64; index++) {
        await cache().loadPRFileContents(args(`${index}`))
      }
      const replacement = Promise.withResolvers<GitHubPRFileContents>()
      mocks.local.mockReturnValueOnce(replacement.promise)
      const second = cache().loadPRFileContents(args())
      if (outcome === 'resolve') {
        pending.resolve({ ...contents, modified: 'stale' })
      } else {
        pending.reject(new Error('stale'))
      }
      await observed
      expect(cache().loadPRFileContents(args())).toBe(second)
      replacement.resolve(contents)
      await second
    }
  )

  it('applies the shared byte budget using UTF-8 bytes and refreshes LRU order', async () => {
    const large = {
      ...contents,
      original: '',
      modified: '界'.repeat(PR_FILE_CONTENT_CACHE_MAX_BYTES / 6)
    }
    mocks.local.mockResolvedValue(large)
    await cache().loadPRFileContents(args('first'))
    await cache().loadPRFileContents(args('second'))
    await cache().loadPRFileContents(args('first'))
    expect(mocks.local).toHaveBeenCalledTimes(2)
    await cache().loadPRFileContents(args('third'))
    await cache().loadPRFileContents(args('first'))
    expect(mocks.local).toHaveBeenCalledTimes(3)
    await cache().loadPRFileContents(args('second'))
    expect(mocks.local).toHaveBeenCalledTimes(4)
  })

  it.each([false, true])('retains oversized contents only as sentinels: %s', async (sentinel) => {
    const large = {
      ...contents,
      modified: 'x'.repeat(PR_FILE_CONTENT_CACHE_MAX_BYTES + 1),
      modifiedTooLarge: sentinel
    }
    mocks.local.mockResolvedValue(large)
    await expect(cache().loadPRFileContents(args())).resolves.toBe(large)
    await expect(cache().loadPRFileContents(args())).resolves.toBe(large)
    expect(mocks.local).toHaveBeenCalledTimes(sentinel ? 1 : 2)
  })
})

it('keeps the dialog and page cache instances independent', async () => {
  const first = dialog.loadPRFileContents(args())
  const second = page.loadPRFileContents(args())
  expect(first).not.toBe(second)
  await Promise.all([first, second])
  expect(mocks.local).toHaveBeenCalledTimes(2)
  for (let index = 0; index < 64; index++) {
    await dialog.loadPRFileContents(args(`${index}`))
  }
  await page.loadPRFileContents(args())
  expect(mocks.local).toHaveBeenCalledTimes(66)
})

it('only explicitly evicts the matching pending page request, not replacements or results', async () => {
  const pending = Promise.withResolvers<GitHubPRFileContents>()
  mocks.local.mockReturnValueOnce(pending.promise)
  const first = page.loadPRFileContents(args())
  page.evictPRFileContentRequest(args(), Promise.resolve(contents))
  expect(page.loadPRFileContents(args())).toBe(first)
  page.evictPRFileContentRequest(args(), first)
  const second = page.loadPRFileContents(args())
  page.evictPRFileContentRequest(args(), first)
  expect(page.loadPRFileContents(args())).toBe(second)
  await second
  pending.resolve({ ...contents, modified: 'stale' })
  await first
  page.evictPRFileContentRequest(args(), second)
  await expect(page.loadPRFileContents(args())).resolves.toBe(contents)
  expect(mocks.local).toHaveBeenCalledTimes(2)
})
