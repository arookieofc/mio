import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import {
  prepareWorkspaceResourceEdit,
  type FileOperation
} from './openidea-workspace-resource-edit'

function withFingerprints(files: FileOperation[]) {
  return {
    files,
    preconditions: files.flatMap((file) =>
      (file.kind === 'rename' ? [file.from, file.to] : [file.path]).map((path) => ({
        path,
        hash: 'captured'
      }))
    )
  }
}

it('keeps workspace edit resource targets inside the project before apply and before undo', async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'mio-workspace-resource-')))
  try {
    const root = join(dir, 'workspace')
    const outside = join(dir, 'outside')
    await Promise.all([mkdir(join(root, '.git'), { recursive: true }), mkdir(outside)])
    const from = join(root, 'source.ts')
    const to = join(root, 'destination.ts')
    const protectedPath = join(outside, 'secret.ts')
    await writeFile(from, 'original')
    await writeFile(protectedPath, 'untouched')
    await symlink(outside, join(root, 'linked'), 'junction')

    for (const path of [
      protectedPath,
      join(root, 'linked', 'secret.ts'),
      join(root, '.git', 'config')
    ]) {
      await expect(
        prepareWorkspaceResourceEdit(
          root,
          withFingerprints([{ kind: 'create', path, overwrite: false }])
        )
      ).rejects.toThrow()
    }

    const plan = await prepareWorkspaceResourceEdit(
      root,
      withFingerprints([{ kind: 'rename', from, to }])
    )
    await plan.checkPaths(false)
    await writeFile(to, 'newly claimed')
    await expect(plan.checkPaths(false)).rejects.toThrow('The edit target moved')
    await expect(plan.checkPaths(true)).rejects.toThrow('The edit target moved')
    expect(await readFile(to, 'utf8')).toBe('newly claimed')
    expect(await readFile(protectedPath, 'utf8')).toBe('untouched')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

it('requires the whole directory snapshot when moving a folder and editing its destination', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'mio-workspace-directory-')))
  try {
    const source = join(root, 'package')
    const oldFile = join(source, 'src', 'main.ts')
    const parent = join(root, 'new')
    const destination = join(parent, 'package')
    const newFile = join(destination, 'src', 'main.ts')
    await mkdir(join(source, 'src'), { recursive: true })
    await writeFile(oldFile, 'export const item = 1\n')
    const files: FileOperation[] = [
      { kind: 'rename', from: source, to: destination },
      { kind: 'edit', path: newFile, edits: [] }
    ]
    const preconditions = [source, parent].map((path) => ({ path, hash: 'captured' }))
    const edit = { files, preconditions }
    await expect(prepareWorkspaceResourceEdit(root, edit)).rejects.toThrow('Update the editor')
    await expect(
      prepareWorkspaceResourceEdit(
        root,
        { files, preconditions: [source, newFile].map((path) => ({ path, hash: 'captured' })) },
        'directories'
      )
    ).rejects.toThrow('fingerprint')

    const plan = await prepareWorkspaceResourceEdit(root, edit, 'directories')
    expect(
      plan.matchesReceipt([source, oldFile, parent], [{ from: source, to: destination }])
    ).toBe(true)
    expect(plan.matchesReceipt([source, oldFile], [{ from: source, to: destination }])).toBe(false)
    expect(plan.affectsResource(join(destination, 'other.ts'))).toBe(true)
    expect(plan.affectsResource(join(root, 'package-backup', 'main.ts'))).toBe(false)
    await plan.checkPaths(false)
    await mkdir(parent)
    await rename(source, destination)
    await plan.checkPaths(true)
    const separate = join(root, 'separate')
    await mkdir(separate)
    await symlink(separate, join(destination, 'unsafe'), 'junction')
    await expect(plan.checkPaths(true)).rejects.toThrow(/protected entries|linked folders/)
    expect(await readFile(newFile, 'utf8')).toBe('export const item = 1\n')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('refuses a recursive delete that would include nested Git metadata', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'mio-workspace-directory-')))
  try {
    const dir = join(root, 'nested')
    await mkdir(dir)
    await writeFile(join(dir, '.git'), 'gitdir: another-checkout\n')
    await expect(
      prepareWorkspaceResourceEdit(
        root,
        withFingerprints([{ kind: 'delete', path: dir, recursive: true }]),
        'directories'
      )
    ).rejects.toThrow('protected entries')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
