import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, link, lstat, readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { hasErrorCode } from '../daemon/endpoint/identity/daemon-process-inspection'

const DATA_FILES = [
  'data.json',
  ...Array.from({ length: 5 }, (_, index) => `data.json.bak.${index + 1}`)
]
const INDEX_FILES = ['profile-index.json.bak', 'profile-index.json']

async function profileEntry(path: string) {
  try {
    return await lstat(path)
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      return null
    }
    throw error
  }
}

async function copyPreviousProfileFile(directory: string, filename: string): Promise<void> {
  const source = join(directory, `orca-${filename}`)
  const target = join(directory, `mio-${filename}`)
  if (!(await profileEntry(source))?.isFile() || (await profileEntry(target))) {
    return
  }
  const staging = join(directory, `.mio-profile-copy-${randomUUID()}`)
  await copyFile(source, staging, constants.COPYFILE_EXCL)
  try {
    await link(staging, target)
  } catch (error) {
    if (!hasErrorCode(error, 'EEXIST')) {
      throw error
    }
  } finally {
    await unlink(staging)
  }
}

/** Run under instance ownership. Publish the index after all the profile files are available. */
export async function migratePreviousProfileFiles(userDataPath: string): Promise<void> {
  const profiles = join(userDataPath, 'profiles')
  const entries = (await profileEntry(profiles))?.isDirectory()
    ? await readdir(profiles, { withFileTypes: true })
    : []
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const directory = join(profiles, entry.name)
      await Promise.all(DATA_FILES.map((name) => copyPreviousProfileFile(directory, name)))
    }
  }
  await Promise.all(DATA_FILES.map((name) => copyPreviousProfileFile(userDataPath, name)))
  for (const name of INDEX_FILES) {
    await copyPreviousProfileFile(userDataPath, name)
  }
}
