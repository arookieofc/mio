import { constants, copyFile, link, lstat, mkdtemp, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { copyPath } from '../../../shared/copy-path'
import { relativePathInsideRoot } from '../../../shared/file-access/cross-platform-path'
import { isHardLinkUnsupported } from '../hard-link-unsupported-error'
import { renameLocalPathSerializedByDestination } from '../destination-serialized-local-rename'

export type WorkspaceCopyKind = 'file' | 'directory'

async function checkedEntry(path: string) {
  const entry = await lstat(path)
  if (!entry.isFile() && !entry.isDirectory()) {
    throw new Error('Only regular files and folders can be copied.')
  }
  return entry
}

export async function copyWorkspaceEntry(
  root: string,
  source: string,
  destination: string,
  kind: WorkspaceCopyKind
): Promise<void> {
  for (const path of [source, destination]) {
    const relative = relativePathInsideRoot(root, path)
    if (!relative || relative.split('/').some((segment) => segment.toLowerCase() === '.git')) {
      throw new Error('Choose items and a destination inside the workspace.')
    }
  }
  const entry = await checkedEntry(source)
  if (entry.isDirectory() !== (kind === 'directory')) {
    throw new Error('The item changed type. Refresh the Explorer and copy it again.')
  }
  if (kind === 'directory' && relativePathInsideRoot(source, destination) !== null) {
    throw new Error('Cannot copy a folder into itself.')
  }
  const staging = await mkdtemp(join(dirname(destination), '.mio-copy-'))
  const prepared = join(staging, 'entry')
  try {
    await copyPath(source, prepared, {
      recursive: kind === 'directory',
      dereference: false,
      filter: async (path) => {
        if (basename(path).toLowerCase() === '.git') {
          return false
        }
        await checkedEntry(path)
        return true
      }
    })
    const staged = await checkedEntry(prepared)
    if (staged.isDirectory() !== (kind === 'directory')) {
      throw new Error('The item changed type. Refresh the Explorer and copy it again.')
    }
    if (kind === 'directory') {
      await renameLocalPathSerializedByDestination(prepared, destination)
    } else {
      try {
        await link(prepared, destination)
      } catch (error) {
        if (!isHardLinkUnsupported(error)) {
          throw error
        }
        await copyFile(prepared, destination, constants.COPYFILE_EXCL)
      }
    }
  } finally {
    await rm(staging, { force: true, recursive: true, maxRetries: 3 }).catch((error) => {
      console.warn('[workspace-copy] Could not clean up the temporary copy:', error)
    })
  }
}
