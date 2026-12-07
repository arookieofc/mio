import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { coverageArtifactPaths } from './openidea-coverage-import-paths'

it('maps a CI prefix within the workspace and refuses links and paths that escape it', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'mio-coverage-paths-'))
  try {
    const workspace = join(temporary, 'workspace')
    const external = join(temporary, 'external')
    await mkdir(join(workspace, 'src'), { recursive: true })
    await mkdir(external)
    await writeFile(join(workspace, 'src', 'file.ts'), 'in workspace')
    await writeFile(join(external, 'decoy.ts'), 'outside workspace')
    await symlink(
      external,
      join(workspace, 'linked'),
      process.platform === 'win32' ? 'junction' : 'dir'
    )
    const paths = coverageArtifactPaths(await realpath(workspace), 'D:\\ci\\repo')
    expect(await paths.sourceFile('d:/ci/repo/src/file.ts')).toBe('src/file.ts')
    const outside = [
      'd:/ci/repository/src/file.ts',
      'd:/ci/repo/src/../src/file.ts',
      'D:\\ci\\repo\\linked\\decoy.ts',
      join(external, 'decoy.ts'),
      '../external/decoy.ts'
    ]
    expect(await Promise.all(outside.map(paths.sourceFile))).toEqual([null, null, null, null, null])
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
})
