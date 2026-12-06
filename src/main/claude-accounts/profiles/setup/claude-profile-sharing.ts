import {
  lstat,
  mkdir,
  readFile,
  readdir,
  realpath,
  rmdir,
  stat,
  symlink,
  unlink
} from 'node:fs/promises'
import { dirname } from 'node:path'
import { isDefinitiveAbsence } from '../../../../shared/errors/definitive-filesystem-absence'
import { writeFileAtomically } from '../../../filesystem/atomic-file-publication'
import type { ClaudeProfileSurfaceOutcome } from '../claude-profile-report'

export async function linkClaudeProfileDirectory(
  source: string,
  target: string,
  platform: NodeJS.Platform
): Promise<ClaudeProfileSurfaceOutcome> {
  let canonical: string
  try {
    canonical = await realpath(source)
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return 'absent'
    }
    throw error
  }
  let entry: Awaited<ReturnType<typeof lstat>> | undefined
  try {
    entry = await lstat(target)
  } catch (error) {
    if (!isDefinitiveAbsence(error)) {
      throw error
    }
  }
  if (entry?.isSymbolicLink()) {
    try {
      return (await realpath(target)) === canonical ? 'unchanged' : 'user-owned'
    } catch (error) {
      if (!isDefinitiveAbsence(error)) {
        throw error
      }
      await unlink(target)
    }
  } else if (entry) {
    if (!entry.isDirectory() || (await readdir(target)).length > 0) {
      return 'user-owned'
    }
    await rmdir(target)
  }
  await mkdir(dirname(target), { recursive: true })
  // Link the source path so later user symlink changes are followed.
  await symlink(source, target, platform === 'win32' ? 'junction' : 'dir')
  return 'linked'
}

/** Copy files because rename-replace saves break links. */
export async function copyClaudeProfileFile(
  source: string,
  target: string,
  render: (sourceText: Buffer) => Buffer = (sourceText) => sourceText
): Promise<ClaudeProfileSurfaceOutcome> {
  let desired: Buffer
  let mode: number
  try {
    desired = render(await readFile(source))
    mode = (await stat(source)).mode & 0o777
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return 'absent'
    }
    throw error
  }
  try {
    if ((await lstat(target)).isSymbolicLink()) {
      return 'user-owned'
    }
    if ((await readFile(target)).equals(desired)) {
      return 'unchanged'
    }
  } catch (error) {
    if (!isDefinitiveAbsence(error)) {
      throw error
    }
  }
  writeFileAtomically(target, desired, { mode })
  return 'synced'
}
