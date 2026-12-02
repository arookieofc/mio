import { expect, it, vi } from 'vitest'
import { getPRFiles } from './pull-request-file-data'
import { getPRFileContents } from './pull-request-file-contents'
import { ghExecFileAsync } from '../../../git/command-runner/hosted-cli/gh-exec-file'

vi.mock('../../../git/command-runner/hosted-cli/gh-exec-file', () => ({
  ghExecFileAsync: vi.fn()
}))

it('returns the current changed files on an explicit refresh', async () => {
  vi.mocked(ghExecFileAsync).mockImplementation(async (args) => ({
    stdout: JSON.stringify([
      {
        filename: args.includes('--cache') ? 'old.ts' : 'current.ts',
        status: 'added',
        additions: 1,
        deletions: 0,
        changes: 1
      }
    ]),
    stderr: ''
  }))
  const repository = { owner: 'acme', repo: 'project', host: 'github.com' }

  await expect(getPRFiles('/repo', 7, repository)).resolves.toMatchObject([{ path: 'old.ts' }])
  await expect(
    getPRFiles('/repo', 7, repository, null, {}, { noCache: true })
  ).resolves.toMatchObject([{ path: 'current.ts' }])
})

it('rejects an unreadable side of a rename and returns both revisions when retried', async () => {
  const request = {
    repoPath: '/repo',
    prRepo: { owner: 'acme', repo: 'project', host: 'github.com' },
    prNumber: 7,
    status: 'renamed' as const,
    path: 'new.txt',
    oldPath: 'old.txt',
    baseSha: 'parent',
    headSha: 'selected'
  }
  let canReadParent = false
  vi.mocked(ghExecFileAsync).mockImplementation(async (args) => {
    switch (args.at(-1) ?? '') {
      case 'repos/acme/project/contents/old.txt?ref=parent':
        if (!canReadParent) {
          throw new Error('HTTP 403')
        }
        return { stdout: '', stderr: '' }
      case 'repos/acme/project/contents/new.txt?ref=selected':
        return { stdout: 'new content', stderr: '' }
      default:
        throw new Error('Unexpected file revision')
    }
  })

  await expect(getPRFileContents(request)).rejects.toThrow(/old\.txt.*parent.*HTTP 403/)
  canReadParent = true
  await expect(getPRFileContents(request)).resolves.toMatchObject({
    original: '',
    modified: 'new content',
    originalIsBinary: false,
    modifiedIsBinary: false
  })
})
