import type { Dirent } from 'node:fs'
import { lstat, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { DirEntry } from '../../../shared/file-listing/directory-entry'
import { mapWithConcurrency } from '../../../shared/concurrency/map-with-concurrency'
import { windowsFsPath } from '../../wsl/filesystem/wsl-unc-drive-fs-path'

export function classifyFilesystemDirectoryEntries(
  dirPath: string,
  entries: readonly Dirent[],
  followSymlinks: boolean,
  authorize: (path: string) => Promise<string>,
  metadataDirPath?: string
): Promise<DirEntry[]> {
  return mapWithConcurrency(entries, 8, async (entry) => {
    const isSymlink = entry.isSymbolicLink()
    let isDirectory = !isSymlink && entry.isDirectory()
    if (isSymlink && followSymlinks) {
      try {
        isDirectory = (
          await stat(windowsFsPath(await authorize(join(dirPath, entry.name))))
        ).isDirectory()
      } catch {
        // Broken or unauthorized targets remain file-like.
      }
    }
    if (metadataDirPath) {
      try {
        const { mtimeMs } = await lstat(join(metadataDirPath, entry.name))
        return { name: entry.name, isDirectory, isSymlink, modifiedAtMs: Math.trunc(mtimeMs) }
      } catch {
        // A disappearing or inaccessible entry can still use the name tie-breaker.
      }
    }
    return { name: entry.name, isDirectory, isSymlink }
  })
}
