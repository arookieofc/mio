import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { copyWorkspaceEntry } from './copy-workspace-entry'

it('keeps a failed or competing folder copy from replacing an existing destination', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'mio-workspace-copy-'))
  try {
    const root = join(temp, 'workspace')
    const source = join(root, 'source')
    const destination = join(root, 'destination')
    const outside = join(temp, 'outside')
    await mkdir(source, { recursive: true })
    await mkdir(outside)
    await writeFile(join(source, 'index.ts'), 'source bytes')
    const symlinkPath = join(source, 'external')
    await symlink(outside, symlinkPath, process.platform === 'win32' ? 'junction' : 'dir')
    await expect(copyWorkspaceEntry(root, source, destination, 'directory')).rejects.toThrow(
      'Only regular files and folders'
    )
    expect(await readdir(root)).toEqual(['source'])
    await rm(symlinkPath)
    await expect(copyWorkspaceEntry(root, source, outside, 'directory')).rejects.toThrow(
      'inside the workspace'
    )
    const results = await Promise.allSettled([
      copyWorkspaceEntry(root, source, destination, 'directory'),
      copyWorkspaceEntry(root, source, destination, 'directory')
    ])
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await readFile(join(destination, 'index.ts'), 'utf8')).toBe('source bytes')
    expect((await readdir(root)).sort()).toEqual(['destination', 'source'])
  } finally {
    await rm(temp, { force: true, recursive: true })
  }
})
